const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { Op } = require('sequelize');
const CareerLead = require('../models/CareerLead');

// Folder where uploaded resumes are stored
const RESUME_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'resumes');
fs.mkdirSync(RESUME_UPLOAD_DIR, { recursive: true });

const ALLOWED_EXTS = new Set(['.pdf', '.doc', '.docx']);
const ALLOWED_MIMES = new Set([
    'application/pdf',
    'application/x-pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream', // fallback used by some browsers for .doc/.docx
]);

const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, RESUME_UPLOAD_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        const base =
            path
                .basename(file.originalname || 'resume', ext)
                .replace(/[^a-zA-Z0-9_-]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .slice(0, 60) || 'resume';
        const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
        cb(null, `${unique}-${base}${ext}`);
    },
});

const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB (matches Careers page limit)
    fileFilter: (_req, file, cb) => {
        const ext = path.extname(file.originalname || '').toLowerCase();
        if (ALLOWED_EXTS.has(ext) && ALLOWED_MIMES.has(file.mimetype)) {
            return cb(null, true);
        }
        return cb(new Error('Only PDF, DOC, and DOCX resume files are allowed'));
    },
});

// Format multer / file-filter errors into readable 400 responses
const getUploadErrorMessage = (err) => {
    if (err instanceof multer.MulterError) {
        return err.code === 'LIMIT_FILE_SIZE'
            ? 'Resume file size must be 10MB or smaller'
            : err.message;
    }
    return err?.message || 'Invalid resume file';
};

// Parse multipart "resume" inside controller if middleware didn't run on the route
const parseResumeIfNeeded = (req, res) =>
    new Promise((resolve, reject) => {
        if (
            req._resumeParsed ||
            req.file ||
            req.readableEnded ||
            !req.is('multipart/form-data')
        ) {
            return resolve();
        }
        upload.single('resume')(req, res, (err) => {
            req._resumeParsed = true;
            if (err) return reject(err);
            return resolve();
        });
    });

// Optional route-level middleware (safe even if createCareerLead also runs parseResumeIfNeeded)
exports.uploadResume = (req, res, next) => {
    upload.single('resume')(req, res, (err) => {
        req._resumeParsed = true;
        if (!err) return next();
        return res.status(400).json({
            success: false,
            message: getUploadErrorMessage(err),
        });
    });
};

exports.RESUME_UPLOAD_DIR = RESUME_UPLOAD_DIR;

// Helper to clean and normalize 10-digit phone
const normalizePhone = (phoneStr) => {
    if (!phoneStr) return '';
    const digits = String(phoneStr).replace(/\D/g, '');
    return digits.length >= 10 ? digits.slice(-10) : digits;
};

// Resolve a stored local resumeUrl safely inside RESUME_UPLOAD_DIR
const resolveLocalResumePath = (resumeUrl) => {
    if (!resumeUrl) return null;

    let storedPath = String(resumeUrl).trim();
    if (/^https?:\/\//i.test(storedPath)) {
        try {
            const parsed = new URL(storedPath);
            if (!parsed.pathname.includes('/uploads/resumes/')) {
                return null; // External URL (e.g., S3 / Cloudinary)
            }
            storedPath = parsed.pathname;
        } catch {
            return null;
        }
    }

    let rawName = path.basename(storedPath);
    try {
        rawName = path.basename(decodeURIComponent(rawName));
    } catch {
        // Keep raw basename if malformed encoding
    }

    const filePath = path.resolve(RESUME_UPLOAD_DIR, rawName);
    if (!filePath.startsWith(RESUME_UPLOAD_DIR + path.sep)) {
        return null; // Prevent path traversal
    }
    return { filePath, rawName };
};

// Best-effort cleanup helper
const removeFileSafe = (filePath) => {
    if (!filePath) return;
    fs.unlink(filePath, () => {});
};

/**
 * @desc    Get all career leads with optional filters
 * @route   GET /api/careers
 */
exports.getCareerLeads = async (req, res) => {
    try {
        const { status, department, search, sortBy } = req.query;
        const whereConditions = {};

        // Status filter (case-insensitive)
        if (status && status !== 'ALL' && status !== 'all') {
            whereConditions.status = { [Op.iLike]: status };
        }

        // Department filter
        if (department && department !== 'ALL' && department !== 'all') {
            whereConditions.department = { [Op.iLike]: `%${department}%` };
        }

        // Global search
        if (search && search.trim()) {
            const q = `%${search.trim()}%`;
            whereConditions[Op.or] = [
                { name: { [Op.iLike]: q } },
                { email: { [Op.iLike]: q } },
                { phone: { [Op.iLike]: q } },
                { jobTitle: { [Op.iLike]: q } },
                { location: { [Op.iLike]: q } },
                { department: { [Op.iLike]: q } },
            ];
        }

        const orderDirection = sortBy === 'oldest' ? 'ASC' : 'DESC';

        const leads = await CareerLead.findAll({
            where: whereConditions,
            order: [
                ['appliedAt', orderDirection],
                ['createdAt', orderDirection],
            ],
        });

        return res.status(200).json({
            success: true,
            count: leads.length,
            data: leads,
        });
    } catch (error) {
        console.error('getCareerLeads error:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to fetch career leads',
        });
    }
};

/**
 * @desc    Submit a new career application lead from website (multipart or JSON)
 * @route   POST /api/careers
 */
exports.createCareerLead = async (req, res) => {
    try {
        try {
            await parseResumeIfNeeded(req, res);
        } catch (uploadErr) {
            return res.status(400).json({
                success: false,
                message: getUploadErrorMessage(uploadErr),
            });
        }

        const {
            jobId,
            jobTitle,
            department,
            name,
            fullName,
            email,
            phone,
            mobile,
            location,
            experience,
            linkedIn,
            portfolio,
            noticePeriod,
            cover,
            coverLetter,
            resumeUrl,
            resumeFileName,
            source,
        } = req.body || {};

        const applicantName = (name || fullName || '').trim();
        const applicantEmail = (email || '').trim().toLowerCase();
        const applicantPhone = (phone || mobile || '').trim();
        const applicantCover = (cover || coverLetter || '').trim();

        if (!applicantName) {
            removeFileSafe(req.file?.path);
            return res.status(400).json({ success: false, message: 'Applicant name is required' });
        }
        if (!applicantEmail) {
            removeFileSafe(req.file?.path);
            return res.status(400).json({ success: false, message: 'Applicant email is required' });
        }
        if (!applicantPhone) {
            removeFileSafe(req.file?.path);
            return res.status(400).json({ success: false, message: 'Applicant phone number is required' });
        }

        const cleanPhone = normalizePhone(applicantPhone);
        const resolvedJobTitle = jobTitle && jobTitle.trim() ? jobTitle.trim() : 'General Application';

        // Infer department if not explicitly given
        let resolvedDept = department && department.trim() ? department.trim() : 'General';
        if (resolvedDept === 'General' && jobId) {
            if (jobId.startsWith('tech-')) resolvedDept = 'Tech';
            else if (jobId.startsWith('prod-')) resolvedDept = 'Product/Business';
            else if (jobId.startsWith('ops-')) resolvedDept = 'Operations';
        }

        // Save uploaded file path into resumeUrl (falls back to req.body.resumeUrl for manual JSON entries)
        let savedResumeUrl = resumeUrl ? String(resumeUrl).trim() : null;
        let savedResumeFileName = resumeFileName ? String(resumeFileName).trim() : null;

        if (req.file) {
            const publicBase = (process.env.PUBLIC_API_URL || '').replace(/\/+$/, '');
            savedResumeUrl = publicBase
                ? `${publicBase}/uploads/resumes/${req.file.filename}`
                : `/uploads/resumes/${req.file.filename}`;
            savedResumeFileName = req.file.originalname;
        }

        const newLead = await CareerLead.create({
            jobId: jobId || 'general',
            jobTitle: resolvedJobTitle,
            department: resolvedDept,
            name: applicantName,
            email: applicantEmail,
            phone: cleanPhone || applicantPhone,
            location: location ? location.trim() : 'Not Specified',
            experience: experience ? experience.trim() : 'Fresher / Any',
            linkedIn: linkedIn ? linkedIn.trim() : null,
            portfolio: portfolio ? portfolio.trim() : null,
            noticePeriod: noticePeriod ? noticePeriod.trim() : 'Immediate',
            cover: applicantCover || null,
            resumeUrl: savedResumeUrl,
            resumeFileName: savedResumeFileName,
            status: 'New',
            source: source || 'BroomBoom Careers Page',
            appliedAt: new Date(),
        });

        console.log(
            `[CareerLead] New applicant received: ${newLead.name} (${newLead.jobTitle}, ${newLead.phone}) | Resume: ${savedResumeUrl || 'none'}`
        );

        return res.status(201).json({
            success: true,
            message: 'Application submitted successfully! Our talent acquisition team will review your profile.',
            data: newLead,
        });
    } catch (error) {
        removeFileSafe(req.file?.path);
        console.error('createCareerLead error:', error);
        return res.status(500).json({
            success: false,
            message: error.message || 'Failed to submit career application',
        });
    }
};

/**
 * @desc    Download (or inline view with ?inline=1) applicant resume
 * @route   GET /api/careers/:id/resume
 */
exports.downloadCareerResume = async (req, res) => {
    try {
        const lead = await CareerLead.findByPk(req.params.id);
        if (!lead || !lead.resumeUrl) {
            return res.status(404).json({ success: false, message: 'No resume uploaded for this candidate' });
        }

        const local = resolveLocalResumePath(lead.resumeUrl);
        if (!local) {
            if (/^https?:\/\//i.test(lead.resumeUrl)) {
                return res.redirect(lead.resumeUrl);
            }
            return res.status(400).json({ success: false, message: 'Invalid resume URL' });
        }

        if (!fs.existsSync(local.filePath)) {
            return res.status(404).json({ success: false, message: 'Resume file not found on server' });
        }

        const safeName = (lead.resumeFileName || local.rawName).replace(/[/\\?%*:|"<>\r\n]/g, '_');

        if (req.query.inline === '1') {
            res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
            return res.sendFile(local.filePath);
        }

        return res.download(local.filePath, safeName);
    } catch (error) {
        console.error('downloadCareerResume error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Get single career lead details
 * @route   GET /api/careers/:id
 */
exports.getCareerLeadById = async (req, res) => {
    try {
        const lead = await CareerLead.findByPk(req.params.id);
        if (!lead) {
            return res.status(404).json({ success: false, message: 'Career lead not found' });
        }
        return res.status(200).json({ success: true, data: lead });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Update career lead status / notes / interview info
 * @route   PATCH /api/careers/:id or PUT /api/careers/:id
 */
exports.updateCareerLead = async (req, res) => {
    try {
        const lead = await CareerLead.findByPk(req.params.id);
        if (!lead) {
            return res.status(404).json({ success: false, message: 'Career lead not found' });
        }

        const allowedFields = [
            'status',
            'notes',
            'location',
            'experience',
            'linkedIn',
            'portfolio',
            'noticePeriod',
            'cover',
        ];
        const updates = {};

        allowedFields.forEach((field) => {
            if (req.body[field] !== undefined) {
                updates[field] = req.body[field];
            }
        });

        if (req.body.status) {
            updates.status = req.body.status;
        }

        await lead.update(updates);

        return res.status(200).json({
            success: true,
            message: 'Career lead updated successfully',
            data: lead,
        });
    } catch (error) {
        console.error('updateCareerLead error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};

/**
 * @desc    Delete a career lead (and remove local resume file if present)
 * @route   DELETE /api/careers/:id
 */
exports.deleteCareerLead = async (req, res) => {
    try {
        const lead = await CareerLead.findByPk(req.params.id);
        if (!lead) {
            return res.status(404).json({ success: false, message: 'Career lead not found' });
        }

        const local = resolveLocalResumePath(lead.resumeUrl);
        await lead.destroy();
        if (local?.filePath) {
            removeFileSafe(local.filePath);
        }

        return res.status(200).json({
            success: true,
            message: 'Career lead deleted successfully',
        });
    } catch (error) {
        console.error('deleteCareerLead error:', error);
        return res.status(500).json({ success: false, message: error.message });
    }
};
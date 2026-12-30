const CareerJob = require('../models/CareerJob');
const GlobalSetting = require('../models/GlobalSetting');

let _tableSynced = false;
async function ensureTable() {
    if (_tableSynced) return;
    await CareerJob.sync({ alter: false });
    _tableSynced = true;
}

const DEFAULT_JOBS = [
    {
        slug: 'tech-lead-fullstack',
        title: 'Lead Full-Stack Engineer (Next.js & Node.js)',
        department: 'Tech',
        location: 'Kolkata, WB (HQ) / Hybrid',
        experience: '4–7 Years',
        type: 'Full Time',
        summary:
            'Architect and scale high-concurrency dispatch engines, real-time map routing, and customer-facing booking portals powering millions of cab trips.',
        responsibilities: [
            'Design and maintain scalable microservices in Node.js, Next.js, and TypeScript.',
            'Optimize real-time geospatial fare calculation algorithms and map routing integrations.',
            'Build resilient caching, queueing, and WebSocket telemetry systems for live pilot-vehicle tracking.',
            'Collaborate closely with product and mobile engineering to release high-impact features.',
        ],
        requirements: [
            '4+ years of hands-on experience with modern React, Next.js, and Node.js.',
            'Deep understanding of distributed systems, Redis, PostgreSQL/MongoDB, and REST/WebSocket APIs.',
            'Experience with cloud infrastructure (AWS/GCP), CI/CD pipelines, and microservices architecture.',
        ],
        perks: ['Competitive salary + ESOPs', 'Health Insurance', 'Workstation allowance', 'Flexible hours'],
        sortOrder: 1,
        isActive: true,
    },
    {
        slug: 'tech-senior-android',
        title: 'Senior Android Developer (Kotlin & Compose)',
        department: 'Tech',
        location: 'Kolkata, WB / Remote',
        experience: '3–6 Years',
        type: 'Full Time',
        summary:
            'Own the BroomBoom Rider and Pilot Partner Android applications, ensuring buttery-smooth 60fps UX, instant location tracking, and offline resilience.',
        responsibilities: [
            'Build and optimize BroomBoom Pilot and Rider Android applications in Kotlin.',
            'Implement battery-efficient foreground GPS services, background ride polling, and push notifications.',
            'Integrate Cashfree / Razorpay payment gateways and secure biometric login flows.',
        ],
        requirements: [
            'Strong proficiency in Kotlin, Android Jetpack, Coroutines, and MVVM/MVI architecture.',
            'Hands-on experience with Google Maps SDK, geolocation tracking, and battery optimization.',
            'Track record of shipping production apps to Google Play Store with 4.5+ star ratings.',
        ],
        perks: ['Competitive salary + ESOPs', 'High-spec dev gear', 'Health cover', 'Annual performance bonus'],
        sortOrder: 2,
        isActive: true,
    },
    {
        slug: 'tech-devops-infra',
        title: 'DevOps & Cloud Infrastructure Engineer',
        department: 'Tech',
        location: 'Remote / Kolkata',
        experience: '3–5 Years',
        type: 'Full Time',
        summary:
            "Maintain 99.99% uptime for BroomBoom's nationwide dispatch cluster, database replication, and geo-distributed API gateways.",
        responsibilities: [
            'Manage AWS cloud infrastructure using Terraform and container orchestration (Docker/K8s).',
            'Monitor application performance with Prometheus, Grafana, and ELK stack.',
            'Enforce zero-trust security policies, automated backups, and disaster recovery drill protocols.',
        ],
        requirements: [
            'Solid experience with AWS (EC2, ECS/EKS, RDS, CloudFront, Route53, IAM).',
            'Strong scripting abilities in Bash and Python.',
            'Experience setting up zero-downtime blue/green CI/CD deployment pipelines.',
        ],
        perks: ['Full remote option', 'Comprehensive health cover', 'Learning budget for cloud certifications'],
        sortOrder: 3,
        isActive: true,
    },
    {
        slug: 'prod-senior-pm',
        title: 'Senior Product Manager — Rider Experience',
        department: 'Product/Business',
        location: 'Kolkata, WB / Hybrid',
        experience: '3–6 Years',
        type: 'Full Time',
        summary:
            'Own the end-to-end customer booking journey, from initial search to ride completion, post-ride feedback, and loyalty retention.',
        responsibilities: [
            'Define product roadmap and KPIs for website and mobile booking funnels.',
            'Analyze user drop-offs, conduct A/B tests on checkout conversions, and optimize cancellation policies.',
            'Partner with engineering, design, and operations teams to ship seamless consumer experiences.',
        ],
        requirements: [
            '3+ years product management experience in consumer tech, mobility, travel, or quick commerce.',
            'Data-driven mindset with deep expertise in Mixpanel, Google Analytics, and SQL.',
            'Exceptional communication and stakeholder management skills.',
        ],
        perks: ['Competitive pay + Equity', 'Annual travel allowance', 'Health & wellness benefits'],
        sortOrder: 4,
        isActive: true,
    },
    {
        slug: 'biz-growth-marketing',
        title: 'Growth & Performance Marketing Specialist',
        department: 'Product/Business',
        location: 'Kolkata, WB / Hybrid',
        experience: '2–5 Years',
        type: 'Full Time',
        summary:
            'Drive customer acquisition across Google Ads, Meta, SEO outstation routes, and strategic regional travel campaigns across Eastern and Northern India.',
        responsibilities: [
            'Scale high-ROI performance marketing campaigns on Google Search, Meta Ads, and regional networks.',
            'Optimize cost-per-acquisition (CPA) and lifetime value (LTV) for outstation and airport routes.',
            'Collaborate with SEO teams to capture organic highway and intercity travel traffic.',
        ],
        requirements: [
            'Proven track record managing ₹10L+ monthly performance ad spend with demonstrable ROI.',
            'Deep analytical skills in Google Ads Manager, Meta Business Suite, and GA4.',
            'Creative mindset with strong copywriting and conversion rate optimization (CRO) skills.',
        ],
        perks: ['Performance incentive bonuses', 'Flexible working environment', 'Company sponsored health plan'],
        sortOrder: 5,
        isActive: true,
    },
    {
        slug: 'biz-b2b-corporate',
        title: 'Corporate Fleet & B2B Partnerships Lead',
        department: 'Product/Business',
        location: 'Kolkata, WB',
        experience: '3–6 Years',
        type: 'Full Time',
        summary:
            'Grow BroomBoom Corporate travel partnerships with IT parks, enterprise clients, and hotel chains for employee transportation and executive cabs.',
        responsibilities: [
            'Identify, pitch, and close high-value corporate travel contracts with companies in Kolkata and metro hubs.',
            'Oversee contract execution, automated monthly GST billing, and dedicated pilot allocation.',
            'Conduct regular quarterly business reviews (QBRs) with key enterprise accounts.',
        ],
        requirements: [
            'Experience in B2B corporate sales, enterprise fleet contracts, or corporate travel management.',
            'Strong executive presence and presentation skills.',
            'Network with corporate HR, admin, and procurement teams is a major plus.',
        ],
        perks: ['Attractive commission structure', 'Fuel & conveyance allowance', 'Corporate travel perks'],
        sortOrder: 6,
        isActive: true,
    },
    {
        slug: 'ops-city-manager',
        title: 'City Fleet Operations Manager',
        department: 'Operations',
        location: 'Kolkata, WB / West Bengal Hubs',
        experience: '2–5 Years',
        type: 'Full Time',
        summary:
            'Lead ground fleet availability, pilot onboarding quality, and airport standby hubs to ensure zero cab cancellations.',
        responsibilities: [
            'Manage pilot partner vehicle verification, background checks, and app training.',
            'Maintain optimal cab availability at major railway junctions, airport terminals, and highway hubs.',
            'Monitor daily service level agreements (SLAs), on-time arrival metrics, and driver earnings.',
        ],
        requirements: [
            '2+ years experience in city operations, fleet logistics, supply chain, or ride-hailing services.',
            'Strong problem-solving capability in fast-paced on-ground environments.',
            'Fluent in Bengali and Hindi, with good working English.',
        ],
        perks: ['Competitive CTC + on-ground allowance', 'Smartphone allowance', 'Quarterly operational bonuses'],
        sortOrder: 7,
        isActive: true,
    },
    {
        slug: 'ops-customer-support-lead',
        title: '24x7 Customer Care & Escalations Lead',
        department: 'Operations',
        location: 'Kolkata, WB',
        experience: '2–4 Years',
        type: 'Full Time',
        summary:
            'Manage our 24x7 passenger helpline and pilot support team, delivering rapid resolutions for live bookings and flight delays.',
        responsibilities: [
            'Lead a team of customer service agents across shifts, ensuring <30s phone response time.',
            'Handle critical passenger escalations, route rerouting, and emergency assistance with empathy.',
            'Analyze support tickets to identify product bottlenecks and improve self-serve FAQ tools.',
        ],
        requirements: [
            'Prior experience in customer support leadership in travel, mobility, or e-commerce.',
            'Excellent telephone etiquette and calm de-escalation skills.',
            'Willingness to manage rotational shifts for 24x7 coverage.',
        ],
        perks: ['Shift allowances', 'Cab pick & drop for night shifts', 'Comprehensive health insurance'],
        sortOrder: 8,
        isActive: true,
    },
];

async function ensureDefaultSeeded() {
    try {
        await ensureTable();
        const seededFlag = await GlobalSetting.findOne({
            where: { key: 'career_jobs_seeded' },
        });
        if (seededFlag) return;

        const existingCount = await CareerJob.count();
        if (existingCount === 0) {
            for (const job of DEFAULT_JOBS) {
                await CareerJob.create(job);
            }
        }
        await GlobalSetting.create({
            key: 'career_jobs_seeded',
            value: { seeded: true, at: new Date().toISOString() },
        }).catch(() => {});
    } catch (err) {
        console.warn('[CareerJobs] Seed notice:', err.message);
    }
}

function sanitizeStringArray(val) {
    if (Array.isArray(val)) {
        return val.map((x) => String(x || '').trim()).filter(Boolean);
    }
    if (typeof val === 'string') {
        return val
            .split(/\r?\n/)
            .map((x) => x.trim())
            .filter(Boolean);
    }
    return [];
}

function buildJobPayload(body = {}, isUpdate = false) {
    const payload = {};
    if (!isUpdate || body.title !== undefined) {
        payload.title = String(body.title || '').trim();
        if (!isUpdate && !body.slug && payload.title) {
            payload.slug = payload.title
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-+|-+$/g, '');
        }
    }
    if (body.slug !== undefined) {
        payload.slug = String(body.slug || '').trim();
    }
    if (!isUpdate || body.department !== undefined) {
        payload.department = String(body.department || '').trim() || 'Tech';
    }
    if (!isUpdate || body.location !== undefined) {
        payload.location = String(body.location || '').trim() || 'Kolkata, WB';
    }
    if (!isUpdate || body.experience !== undefined) {
        payload.experience = String(body.experience || '').trim() || '1–3 Years';
    }
    if (!isUpdate || body.type !== undefined) {
        payload.type = String(body.type || '').trim() || 'Full Time';
    }
    if (!isUpdate || body.summary !== undefined) {
        payload.summary = String(body.summary || '').trim();
    }
    if (!isUpdate || body.responsibilities !== undefined) {
        payload.responsibilities = sanitizeStringArray(body.responsibilities);
    }
    if (!isUpdate || body.requirements !== undefined) {
        payload.requirements = sanitizeStringArray(body.requirements);
    }
    if (!isUpdate || body.perks !== undefined) {
        payload.perks = sanitizeStringArray(body.perks);
    }
    if (!isUpdate || body.sortOrder !== undefined) {
        payload.sortOrder = parseInt(body.sortOrder, 10) || 0;
    }
    if (!isUpdate || body.isActive !== undefined) {
        payload.isActive = body.isActive === undefined ? true : Boolean(body.isActive);
    }
    return payload;
}

function formatJob(job) {
    const plain = typeof job.toJSON === 'function' ? job.toJSON() : { ...job };
    return {
        ...plain,
        responsibilities: Array.isArray(plain.responsibilities) ? plain.responsibilities : [],
        requirements: Array.isArray(plain.requirements) ? plain.requirements : [],
        perks: Array.isArray(plain.perks) ? plain.perks : [],
        _id: plain.id,
    };
}

exports.getPublicJobs = async (_req, res) => {
    try {
        await ensureDefaultSeeded();
        const rows = await CareerJob.findAll({
            where: { isActive: true },
            order: [
                ['sortOrder', 'ASC'],
                ['createdAt', 'DESC'],
            ],
        });
        const jobs = rows.map(formatJob);
        return res.status(200).json({ success: true, jobs, data: jobs });
    } catch (error) {
        console.error('[CareerJobs] Public fetch error:', error);
        return res.status(500).json({ success: false, message: 'Failed to load job openings' });
    }
};

exports.getAdminJobs = async (_req, res) => {
    try {
        await ensureDefaultSeeded();
        const rows = await CareerJob.findAll({
            order: [
                ['sortOrder', 'ASC'],
                ['createdAt', 'DESC'],
            ],
        });
        const jobs = rows.map(formatJob);
        return res.status(200).json({ success: true, jobs, data: jobs });
    } catch (error) {
        console.error('[CareerJobs] Admin fetch error:', error);
        return res.status(500).json({ success: false, message: 'Failed to load job openings' });
    }
};

exports.createJob = async (req, res) => {
    try {
        await ensureTable();
        const payload = buildJobPayload(req.body, false);
        if (!payload.title) {
            return res.status(400).json({ success: false, message: 'Job title is required' });
        }
        const created = await CareerJob.create(payload);
        await GlobalSetting.findOrCreate({
            where: { key: 'career_jobs_seeded' },
            defaults: {
                key: 'career_jobs_seeded',
                value: { seeded: true, at: new Date().toISOString() },
            },
        }).catch(() => {});

        const formatted = formatJob(created);
        return res.status(201).json({ success: true, job: formatted, data: formatted });
    } catch (error) {
        console.error('[CareerJobs] Create error:', error);
        return res.status(400).json({ success: false, message: error.message || 'Failed to create job posting' });
    }
};

exports.updateJob = async (req, res) => {
    try {
        await ensureTable();
        const job = await CareerJob.findByPk(req.params.id);
        if (!job) {
            return res.status(404).json({ success: false, message: 'Job posting not found' });
        }
        const updates = buildJobPayload(req.body, true);
        await job.update(updates);
        const formatted = formatJob(job);
        return res.status(200).json({ success: true, job: formatted, data: formatted });
    } catch (error) {
        console.error('[CareerJobs] Update error:', error);
        return res.status(400).json({ success: false, message: error.message || 'Failed to update job posting' });
    }
};

exports.deleteJob = async (req, res) => {
    try {
        await ensureTable();
        const job = await CareerJob.findByPk(req.params.id);
        if (!job) {
            return res.status(404).json({ success: false, message: 'Job posting not found' });
        }
        await job.destroy();
        return res.status(200).json({ success: true, message: 'Job posting deleted' });
    } catch (error) {
        console.error('[CareerJobs] Delete error:', error);
        return res.status(500).json({ success: false, message: 'Failed to delete job posting' });
    }
};

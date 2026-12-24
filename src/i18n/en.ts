import { pages } from './en.pages.ts';

export const en = {
  pages,
  skipToContent: 'Skip to content',
  menu: 'Menu',
  close: 'Close',
  goTo: 'Go to',
  mainNavigation: 'Main',
  footerNavigation: 'Footer',
  language: 'Language',
  talkToEngineer: 'Talk to an engineer',
  tagline: 'Trusted data for physical products.',

  nav: {
    products: 'Products',
    services: 'Services',
    research: 'Research',
    trust: 'Trust',
    company: 'Company',
  },
  footer: {
    portfolio: 'Full portfolio',
    trustCentre: 'Trust centre',
    securityContact: 'Security contact',
    careers: 'Careers',
    insights: 'Insights',
    legalNotice: 'Legal notice',
    privacy: 'Privacy',
    accessibility: 'Accessibility',
  },

  readiness: {
    available: 'Available now',
    planned: 'Planned',
    'built-with-you': 'Built with you',
    'in-research': 'In research',
  },
  seeAll: (count: number) => `See all ${count}`,

  home: {
    title: 'Eurasian Horizon: trusted data for physical products',
    description:
      'Digital product passports for EU product requirements and digital twins for equipment and sites. Our engineers help protect the data behind both.',
    headline: 'Trusted data for physical products',
    intro:
      'We build digital product passports for EU product requirements and digital twins for equipment and sites. Our engineers help protect the data behind both.',
    openPassport: 'Open a sample passport',
    bands: {
      research: 'Research, further out',
      service: 'Services, built with you',
      product: 'Products, ready now',
    },

    tasksHeading: 'What are you trying to get done?',
    tasks: {
      battery: {
        task: (month: string) => `Prepare for the ${month} battery passport deadline`,
        link: 'See the passport product',
      },
      twin: {
        task: 'Test a change to a machine or site before making it',
        link: 'See digital twins',
      },
      privateAi: {
        task: 'Use AI on data that must stay confidential',
        link: 'See AI and privacy services',
      },
      partner: {
        task: 'Find a technical partner for a funded project',
        link: 'See research projects',
      },
    },

    tasksDate: (date: string) => `Battery passport date checked on ${date}:`,

    passportHeading: 'One product, three views',
    passportIntro:
      'A passport shows each reader only what they are entitled to see. Switch the view to see which fields open and which stay closed.',
    passportNote:
      'These views are illustrative. Who may read which field in a real passport depends on the rules for that product.',
    explorePassports: 'Explore digital product passports',

    piecesHeading: 'How the pieces work together',
    piecesNote: 'This shows how the fields connect. It is not one product.',
    pieces: [
      {
        verb: 'Capture',
        field: 'Digital twin',
        text: 'Live state from sensors, machines and design files',
      },
      {
        verb: 'Record',
        field: 'Product passport',
        text: 'One structured record for each product',
      },
      {
        verb: 'Prove',
        field: 'Blockchain',
        text: 'Tamper-evident history between companies',
      },
      {
        verb: 'Interpret',
        field: 'AI',
        text: 'Answers and warnings drawn from the record',
      },
    ],
    protect: {
      verb: 'Protect',
      text: 'Security and privacy engineering can support every step, from device identity to who may read which field',
    },

    researchHeading: 'Research you can check',
    researchIntro:
      'Each project lists its question, partners, funding and outputs, including what did not work.',
    researchColumns: { question: 'Question', funding: 'Funding', output: 'Output' },
    researchEmpty: 'No research projects are published yet.',

    contactHeading: 'Talk to the person who would do the work',
    contactIntro: (responseTime: string) =>
      `Tell us the product, the deadline and what you already have. An engineer replies within ${responseTime}, and says so if we are not the right fit.`,
    contactEmail: 'Work email',
    contactQuestion: 'What do you need to get done?',
    contactSend: 'Send to an engineer',
    contactRetention: (period: string) => `We keep your email and message for up to ${period}.`,
    contactNotConnected: '[Enquiry storage needed: this form does not send yet]',
  },

  passport: {
    title: 'Sample battery passport',
    fictional: 'Fictional data, for demonstration',
    viewAs: 'View this passport as',
    views: { public: 'Public', repairer: 'Repairer', authority: 'Authority' },
    closed: {
      public: 'Visible to everyone',
      repairer: 'Visible to repairers and authorities',
      authority: 'Only visible to authorities',
    },
    qrLabel: 'QR code that opens this sample passport',
    qrMissing: '[QR code: needs the site address]',
  },
};

export type Copy = typeof en;

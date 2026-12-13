// Held-out cases. Written after the rule fixes and never used to tune a rule.
// If the engine fails here, that is a real generalisation gap.

export const HOLDOUT = [
  {
    id: 'hold-ctr-saas',
    title: 'عقد اشتراك منصة — SaaS subscription',
    source_type: 'contract',
    expect: ['CTR-01', 'CTR-02', 'CTR-03', 'CTR-04'],
    text: `اتفاقية اشتراك منصة إدارة المشاريع

1. الاشتراك: 120,000 ريال سنوياً.
2. المسؤولية: يتحمل المشترك مسؤولية غير محدودة عن أي مطالبة تنشأ عن استخدام المنصة.
3. التجديد: يتجدد الاشتراك تلقائياً لمدة سنة ما لم يُشعر الطرف الآخر قبل 60 يوماً.
4. الإنهاء: يجوز إنهاء الاتفاقية بإشعار كتابي قبل 30 يوماً.
5. القانون: يخضع هذا العقد لأحكام قانون إنجلترا، وتختص محاكم لندن بأي نزاع.`,
  },
  {
    id: 'hold-email-sanctions',
    title: 'بريد شحنة — Shipment email',
    source_type: 'email',
    expect: ['AML-03'],
    text: `From: logistics@nakhil.example
To: cfo@nakhil.example
Subject: Shipment 4471

The client asked to route the shipment to Syria through a broker in Amman.
The bank called about the payment and asked whether the buyer is on the sanctioned list.
Please confirm before we release the goods.`,
  },
  {
    id: 'hold-pol-records',
    title: 'سياسة السجلات — Records policy',
    source_type: 'policy',
    expect: ['REC-01'],
    text: `سياسة إدارة السجلات

نحفظ سجلات العقود والفواتير في النظام المالي.
نعدم السجلات بعد سنة من انتهاء العلاقة التعاقدية لتوفير مساحة التخزين.
طلبات الوصول إلى السجلات تُرفع إلى مدير الإدارة.`,
  },
  {
    id: 'hold-email-clean',
    title: 'بريد مورد عادي — Routine supplier email (control case)',
    source_type: 'email',
    expect: [],
    text: `From: supplier@steel.example
To: procurement@nakhil.example
Subject: Quotation 2027-118

Thank you for your request. Our quotation is attached: 42 tonnes of rebar
at 2,850 riyals per tonne, valid for 30 days, delivery in Jeddah port.
We can meet your team on Wednesday at 11:00 to review the specification.
Best regards,
Sales team`,
  },
  {
    id: 'hold-email-clinic',
    title: 'بريد عيادة — Clinic email',
    source_type: 'email',
    expect: ['PDPL-04', 'ZAT-02'],
    text: `From: clinic@nakhil.example
To: accounts@nakhil.example
Subject: Insurer file

We share the health data of patients with the insurer without consent.
The invoice was issued with no QR code, so the insurer rejected it.`,
  },
  {
    id: 'hold-ctr-cover',
    title: 'اتفاقية توزيع — Distribution agreement (front partner)',
    source_type: 'contract',
    expect: ['COR-01', 'COR-02'],
    text: `اتفاقية توزيع منتجات

يدير الطرف الثاني النشاط باسم مواطن سعودي مقابل مبلغ شهري ثابت.
المستثمر الأجنبي يعمل بدون ترخيص استثمار في هذا النشاط.
مدة الاتفاقية سنتان، والسرية خمس سنوات، والإنهاء بإشعار 30 يوماً.`,
  },
];

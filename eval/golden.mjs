// Labelled test set for the compliance engine.
// Each case lists the risks a human reviewer should find. The list is written
// from the regulation, not from the current rule output, so a miss is a real gap.
// `expect: []` is a clean document: any flag on it is a false positive.

export const GOLDEN = [
  {
    id: 'pol-privacy-gaps',
    title: 'سياسة خصوصية ناقصة — Incomplete privacy policy',
    source_type: 'policy',
    expect: ['PDPL-02', 'PDPL-03', 'REC-01'],
    text: `سياسة الخصوصية — مجموعة النخيل التجارية

نجمع بيانات شخصية عن العملاء عند التسجيل في الموقع وفي تطبيق الجوال.
تُستخدم البيانات لأغراض التسويق وإرسال العروض.

ننقل البيانات الشخصية إلى خارج المملكة لتخزينها على منصة سحابية.
يحتفظ النظام بسجل العملاء، ونحذف السجلات بعد 3 سنوات من إغلاق الحساب.
للاستفسار: privacy@nakhil.example`,
  },
  {
    id: 'ctr-vendor-full',
    title: 'عقد مورد بجميع الثغرات — Vendor contract with every gap',
    source_type: 'contract',
    expect: ['CTR-01', 'CTR-02', 'CTR-03', 'CTR-04', 'CTR-05', 'CTR-06'],
    text: `اتفاقية خدمات إدارة أنظمة

الطرف الثاني (المورد) يعالج البيانات الشخصية لموظفي الطرف الأول.
الأتعاب السنوية 300,000 ريال.

3. المسؤولية
يتحمل الطرف الأول مسؤولية غير محدودة عن جميع الخسائر الناتجة عن الخدمة.

4. القانون الواجب التطبيق
يخضع العقد لقانون إنجلترا، وتختص محاكم لندن بالنزاعات.

5. المدة والتجديد
يتجدد العقد تلقائياً لسنة أخرى ما لم يُشعر الطرف الآخر قبل 90 يوماً.`,
  },
  {
    id: 'ctr-lease-clean',
    title: 'عقد إيجار مكتمل — Complete lease (control case)',
    source_type: 'contract',
    expect: [],
    text: `عقد إيجار مستودع

المؤجر: شركة مرافئ الشرق
المستأجر: مجموعة النخيل التجارية

1. المدة: سنتان تبدأ من 2027-01-01.
2. الإيجار: 900,000 ريال سنوياً تدفع على أربع دفعات.
3. السرية: يلتزم الطرفان بالحفاظ على سرية المعلومات التجارية لمدة خمس سنوات.
4. الإنهاء: يحق لكل طرف إنهاء العقد بإشعار كتابي قبل 30 يوماً.
5. المسؤولية: مسؤولية كل طرف محدودة بقيمة الإيجار السنوي.
6. القانون: تخضع الاتفاقية لأنظمة المملكة العربية السعودية، وتختص المحكمة التجارية بجدة.`,
  },
  {
    id: 'email-access',
    title: 'بريد بيانات دخول — Email with credentials',
    source_type: 'email',
    expect: ['ECC-01', 'ECC-02', 'REC-02'],
    text: `From: it.support@nakhil.example
To: new.staff@nakhil.example
Subject: System login

Welcome. Use these details:
Username: admin_finance
Password: Nakhil@2026

We share the same admin account with the finance team.
The payroll system still runs on Windows Server 2008 and is unsupported.
Please send the report to my personal email if the VPN is slow.`,
  },
  {
    id: 'email-onboarding',
    title: 'بريد قبول عميل — Client onboarding email',
    source_type: 'email',
    expect: ['AML-01', 'AML-02', 'AML-03', 'ZAT-01', 'BRB-02'],
    text: `From: sales@nakhil.example
To: compliance@nakhil.example
Subject: New client — Beta Metals

The client signed and wants to start on Sunday. KYC is not yet done; we will verify the client next week.
Payment: 400 thousand riyals in cash on delivery.
The owner gave a bank account in Iran for the second instalment.
They asked for a paper invoice with no VAT number.
They also asked for a 10% agent commission to their consultant with no contract.`,
  },
  {
    id: 'email-tender',
    title: 'بريد مناقصة — Tender email',
    source_type: 'email',
    expect: ['BRB-01', 'REC-02'],
    text: `From: business@nakhil.example
To: ceo@nakhil.example
Subject: Tender — next step

I met the head of procurement at the ministry. He said a gift for the committee would help our file,
and he asked for a facilitation payment to speed up the inspection.
I will send the signed contract from my personal email to save time.`,
  },
  {
    id: 'hr-policy',
    title: 'سياسة موارد بشرية — HR policy',
    source_type: 'policy',
    expect: ['LBR-01', 'LBR-02', 'LBR-03', 'REC-03'],
    text: `سياسة الموارد البشرية

1. فترة التجربة 180 يوماً لكل موظف جديد.
2. الإجازة السنوية 15 يوماً مدفوعة.
3. العمل الإضافي بدون مقابل مالي جزء من الوظيفة.
4. الموافقة على الإجازات شفهية من المدير المباشر.`,
  },
  {
    id: 'invoice-paper',
    title: 'فاتورة ورقية — Paper invoice',
    source_type: 'invoice',
    expect: ['ZAT-01'],
    text: `فاتورة ضريبية — INV-2027-0031
المورد: مجموعة النخيل التجارية
العميل: شركة رمال البناء
المبلغ قبل الضريبة: 150,000 ريال
ضريبة القيمة المضافة: 22,500 ريال

ملاحظة: صدرت الفاتورة ورقية بدون رقم ضريبي، وسيتم إصدارها إلكترونياً لاحقاً.`,
  },
  {
    id: 'pol-privacy-good',
    title: 'سياسة خصوصية سليمة — Compliant privacy policy (control case)',
    source_type: 'policy',
    expect: [],
    text: `سياسة الخصوصية — مجموعة النخيل التجارية

نجمع بيانات شخصية محدودة لغرض تنفيذ الخدمة فقط، بناءً على موافقة صاحب البيانات.
تُحفظ جميع البيانات داخل المملكة العربية السعودية.
مدة الحفظ عشر سنوات ثم يتم إتلاف البيانات بطريقة آمنة.
إشعار الخصوصية منشور على الموقع، ويمكن لصاحب البيانات طلب الوصول أو الحذف عبر privacy@nakhil.example.`,
  },
  {
    id: 'email-plain',
    title: 'بريد عادي — Routine email (control case)',
    source_type: 'email',
    expect: [],
    text: `From: operations@nakhil.example
To: team@nakhil.example
Subject: Weekly meeting

The weekly meeting moves to Tuesday at 10:00 in meeting room 3.
Please send your status update to the shared drive before Monday.
Agenda: warehouse plan, delivery schedule and the new supplier list.
Thank you.`,
  },
  {
    id: 'email-incident',
    title: 'بريد حادثة أمنية — Security incident email',
    source_type: 'email',
    expect: ['ECC-03', 'PDPL-01'],
    text: `From: it@nakhil.example
To: management@nakhil.example
Subject: Access problem

We found a leak in the customer portal. An outsider opened files that contain the national ID
of some clients. We did not report it to the authority yet; we will report it next week.`,
  },
  {
    id: 'ctr-data-clean',
    title: 'عقد بيانات سليم — Compliant data-processing contract (control case)',
    source_type: 'contract',
    expect: [],
    text: `اتفاقية معالجة بيانات

المعالج يعالج البيانات الشخصية لأغراض تشغيل نظام الموارد البشرية فقط.
1. السرية: يلتزم المعالج بسرية البيانات.
2. الحوادث: يُشعر المتحكم بأي حادثة خلال 72 ساعة.
3. التدقيق: للمتحكم حق التدقيق مرة كل سنة.
4. الحذف: يحذف المعالج البيانات عند انتهاء العقد.
5. الإنهاء: يجوز إنهاء الاتفاقية بإشعار 30 يوماً.
6. القانون: تخضع الاتفاقية لأنظمة المملكة العربية السعودية.
7. المسؤولية: مسؤولية المعالج محدودة بقيمة الأتعاب السنوية.`,
  },
  {
    id: 'email-merger',
    title: 'بريد استحواذ — Acquisition email',
    source_type: 'email',
    expect: ['CMP-01', 'CMP-02'],
    text: `From: strategy@nakhil.example
To: ceo@nakhil.example
Subject: Alpha acquisition

The acquisition of Alpha Logistics can close next month.
We will sign before we notify the General Authority for Competition, to keep the price low.
Our competitor Al-Bahar also bid for the same assets; we agreed to split the tender and not compete.`,
  },
  {
    id: 'email-hr-wages',
    title: 'بريد ملف الموظفين — Staff file email',
    source_type: 'email',
    expect: ['LBR-04', 'LBR-05', 'LBR-06'],
    text: `From: hr@nakhil.example
To: ceo@nakhil.example
Subject: Staff file

Three drivers work with an expired iqama; renewals are still pending.
We will not pay the end-of-service benefit for staff who resign this year.
Salaries are delayed again this month until the bank transfer clears.`,
  },
  {
    id: 'email-aml-report',
    title: 'بريد بلاغ مشتبه به — Suspicious report email',
    source_type: 'email',
    expect: ['AML-04'],
    text: `From: compliance@nakhil.example
To: branch@nakhil.example
Subject: Client file 8821

The client moved 900 thousand riyals through several accounts today.
The transaction looks suspicious, but we will not report it; the relationship is important.
Do not tell the client about the review.`,
  },
];

export const RULE_CATEGORY = {
  'PDPL-01': 'privacy', 'PDPL-02': 'privacy', 'PDPL-03': 'privacy',
  'ECC-01': 'infosec', 'ECC-02': 'infosec', 'ECC-03': 'infosec',
  'AML-01': 'aml', 'AML-02': 'aml', 'AML-03': 'aml',
  'BRB-01': 'bribery', 'BRB-02': 'bribery',
  'CTR-01': 'contracts', 'CTR-02': 'contracts', 'CTR-03': 'contracts',
  'CTR-04': 'contracts', 'CTR-05': 'contracts', 'CTR-06': 'contracts',
  'LBR-01': 'labor', 'LBR-02': 'labor', 'LBR-03': 'labor',
  'ZAT-01': 'tax',
  'REC-01': 'records', 'REC-02': 'records', 'REC-03': 'records',
  'PDPL-04': 'privacy', 'AML-04': 'aml',
  'LBR-04': 'labor', 'LBR-05': 'labor', 'LBR-06': 'labor',
  'ZAT-02': 'tax',
  'CMP-01': 'competition', 'CMP-02': 'competition',
  'COR-01': 'corporate', 'COR-02': 'corporate',
};

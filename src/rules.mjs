// Compliance rule catalog.
// Each rule has bilingual text, a regulator reference, a severity and regex
// patterns that run against document text (Arabic and English).
// Rules with `clause` are "missing clause" checks for contracts: they fire only
// when none of the phrases is found.

const SEVERITY_WEIGHT = { critical: 40, high: 25, medium: 12, low: 5 };

export const CATEGORIES = {
  privacy: { en: 'Data Privacy', ar: 'حماية البيانات', color: '#7c3aed' },
  infosec: { en: 'Information Security', ar: 'أمن المعلومات', color: '#2563eb' },
  aml: { en: 'AML & Financial Crime', ar: 'مكافحة غسل الأموال', color: '#b91c1c' },
  bribery: { en: 'Anti-Bribery & Integrity', ar: 'النزاهة ومكافحة الفساد', color: '#c2410c' },
  contracts: { en: 'Contracts', ar: 'العقود', color: '#0f766e' },
  labor: { en: 'Labor & HR', ar: 'العمل والموارد البشرية', color: '#a16207' },
  tax: { en: 'Tax & E-Invoicing', ar: 'الزكاة والفوترة', color: '#4d7c0f' },
  records: { en: 'Records & Confidentiality', ar: 'السجلات والسرية', color: '#475569' },
  competition: { en: 'Competition', ar: 'المنافسة', color: '#0e7490' },
  corporate: { en: 'Corporate & Investment', ar: 'الشركات والاستثمار', color: '#6d28d9' },
};

export const RULES = [
  {
    id: 'PDPL-01',
    category: 'privacy',
    regulator: 'SDAIA – PDPL',
    severity: 'high',
    title: { en: 'Personal data shared by email', ar: 'مشاركة بيانات شخصية بالبريد الإلكتروني' },
    description: {
      en: 'Personal data (national ID, phone, address, bank details) appears in a message that is not a secured system. PDPL requires limiting access and protecting personal data.',
      ar: 'تظهر بيانات شخصية (هوية وطنية، رقم جوال، عنوان، بيانات بنكية) في رسالة غير محمية. نظام حماية البيانات الشخصية يفرض تحديد صلاحيات الوصول وحماية البيانات.',
    },
    recommendation: {
      en: 'Move the data to the approved secure portal, delete it from email and notify the privacy officer.',
      ar: 'انقل البيانات إلى البوابة الآمنة المعتمدة، واحذفها من البريد، وأبلغ مسؤول الخصوصية.',
    },
    patterns: [
      /(?:national id|iqama|هوية وطنية|رقم الهوية|رقم الإقامة)[^.\n]{0,40}\d/i,
      /(?:national id|iqama|رقم الهوية|رقم الإقامة|هوية وطنية)[\s\S]{0,60}(?:of (?:some |our )?clients?|of (?:some |our )?customers?|للعملاء|للموظفين|الموظفين)/i,
      /(?:iban|account number|رقم الحساب|آيبان)[^.\n]{0,40}[A-Z]{2}\d{2}/i,
    ],
  },
  {
    id: 'PDPL-02',
    category: 'privacy',
    regulator: 'SDAIA – PDPL (Art. 29)',
    severity: 'critical',
    title: { en: 'Transfer of personal data outside the Kingdom', ar: 'نقل بيانات شخصية خارج المملكة' },
    description: {
      en: 'The text describes sending or storing personal data in a system or country outside Saudi Arabia without an approved safeguard or permit.',
      ar: 'يشير النص إلى إرسال أو تخزين بيانات شخصية في نظام أو دولة خارج السعودية دون ضمانة معتمدة أو ترخيص.',
    },
    recommendation: {
      en: 'Confirm a lawful transfer basis with SDAIA, or host the data inside the Kingdom. Record the approval.',
      ar: 'تحقق من أساس نظامي للنقل مع سدايا، أو استضف البيانات داخل المملكة. وثّق الموافقة.',
    },
    patterns: [
      /(?:transfer|export|store|host|نقل|تخزين|استضافة)[^.\n]{0,60}(?:outside (?:the Kingdom|Saudi)|abroad|خارج المملكة)/i,
      /(?:servers?|data ?cent(?:er|re)|سيرفرات|مراكز بيانات)[^.\n]{0,40}(?:Ireland|Germany|Frankfurt|Dubai|AWS eu|خارج)/i,
    ],
  },
  {
    id: 'PDPL-03',
    category: 'privacy',
    regulator: 'SDAIA – PDPL',
    severity: 'medium',
    title: { en: 'Processing without a stated lawful basis', ar: 'معالجة بيانات دون أساس نظامي' },
    description: {
      en: 'The document describes collecting or using personal data, but no consent, contract basis or privacy notice is stated.',
      ar: 'يذكر المستند جمع أو استخدام بيانات شخصية، لكنه لا يذكر موافقة أو أساساً تعاقدياً أو إشعار خصوصية.',
    },
    recommendation: {
      en: 'Add the lawful basis and the privacy notice reference to the document.',
      ar: 'أضف الأساس النظامي ومرجع إشعار الخصوصية إلى المستند.',
    },
    absent: [/consent|موافقة|lawful basis|أساس نظامي|privacy notice|إشعار خصوصية/i],
    patterns: [
      /(?:we collect|collects|نجمع|يتم جمع)[^.\n]{0,60}(?:personal data|بيانات شخصية)/i,
    ],
  },
  {
    id: 'ECC-01',
    category: 'infosec',
    regulator: 'NCA – ECC 2-2',
    severity: 'critical',
    title: { en: 'Credentials or admin access shared', ar: 'مشاركة كلمات مرور أو صلاحيات مدير' },
    description: {
      en: 'A password, admin login or access code is shared in a message. NCA ECC requires unique accounts and protected credentials.',
      ar: 'كلمة مرور أو حساب مدير أو رمز وصول تمت مشاركته في رسالة. ضوابط NCA ECC تفرض حسابات منفردة وحماية بيانات الدخول.',
    },
    recommendation: {
      en: 'Revoke the shared credentials, reset them and move to the password vault with named accounts.',
      ar: 'ألغِ بيانات الدخول المشتركة وأعد تعيينها، وانقلها إلى خزنة كلمات المرور بحسابات شخصية.',
    },
    patterns: [
      /(?:password|passcode|pwd|كلمة المرور|كلمة السر|الرمز السري)[^.\n]{0,30}[:=]\s*\S+/i,
      /(?:shared admin|admin account|حساب المدير|صلاحيات المدير)[^.\n]{0,60}(?:share|نشارك|مشترك|نفس)/i,
    ],
  },
  {
    id: 'ECC-02',
    category: 'infosec',
    regulator: 'NCA – ECC 1-1',
    severity: 'high',
    title: { en: 'Unsupported software or missing patching', ar: 'برمجيات غير مدعومة أو نقص في التحديثات' },
    description: {
      en: 'The system is out of support or patching is deferred. This creates known vulnerabilities.',
      ar: 'النظام خارج الدعم أو تم تأجيل التحديثات. هذا يخلق ثغرات معروفة.',
    },
    recommendation: {
      en: 'Plan the upgrade, apply vendor patches monthly and record the exception if a delay is needed.',
      ar: 'خطط للترقية، وطبّق تحديثات المورد شهرياً، وسجّل استثناءً عند الحاجة للتأخير.',
    },
    patterns: [
      /(?:end[- ]of[- ]life|unsupported|no longer supported|لم يعد مدعوم|انتهى دعم|نؤجل التحديث|بدون تحديثات)/i,
      /(?:Windows Server 2008|Windows 7|PHP 5|نظام قديم)/i,
    ],
  },
  {
    id: 'ECC-03',
    category: 'infosec',
    regulator: 'NCA – ECC 2-9',
    severity: 'high',
    title: { en: 'Security incident not reported on time', ar: 'حادثة أمنية لم تُبلَّغ في وقتها' },
    description: {
      en: 'A breach or incident is described but reporting to the authority is delayed or not mentioned. ECC requires notification without delay.',
      ar: 'تم ذكر اختراق أو حادثة لكن الإبلاغ للجهة المختصة متأخر أو غير مذكور. الضوابط تفرض الإبلاغ دون تأخير.',
    },
    recommendation: {
      en: 'Report to the NCA and SDAIA within the required window and record the notification.',
      ar: 'أبلغ الهيئة الوطنية للأمن السيبراني وسدايا خلال المدة المطلوبة، ووثّق الإبلاغ.',
    },
    patterns: [
      /(?:breach|leak|incident|اختراق|تسريب|حادثة)[\s\S]{0,220}?(?:next week|after the holiday|did not report|not reported|لم نبلغ|بدون إبلاغ|نؤجل)/i,
    ],
  },
  {
    id: 'AML-01',
    category: 'aml',
    regulator: 'SAMA – AML/CFT',
    severity: 'critical',
    title: { en: 'Large cash payment without controls', ar: 'دفعة نقدية كبيرة بدون ضوابط' },
    description: {
      en: 'A cash payment is described. Cash above the reporting threshold needs source-of-funds checks and a report.',
      ar: 'تم ذكر دفعة نقدية. المبالغ النقدية فوق حد الإبلاغ تحتاج التحقق من مصدر الأموال وتقريراً.',
    },
    recommendation: {
      en: 'Require a bank transfer, record source of funds and file the required report if the threshold is met.',
      ar: 'اطلب التحويل البنكي، ووثّق مصدر الأموال، وقدّم التقرير المطلوب عند بلوغ الحد.',
    },
    patterns: [
      /(?:cash|نقداً|نقدا|cash payment)[^.\n]{0,60}(?:\d{3,}|\d+\s*(?:thousand|million|ألف|مليون))/i,
      /(?:in cash|بالنقد|دفعة نقدية)/i,
    ],
  },
  {
    id: 'AML-02',
    category: 'aml',
    regulator: 'SAMA – AML/CFT / CMA',
    severity: 'high',
    title: { en: 'Customer verification (KYC) not completed', ar: 'التحقق من العميل (اعرف عميلك) غير مكتمل' },
    description: {
      en: 'A client or counterparty is onboarded, but identity checks or beneficial-owner checks are missing.',
      ar: 'تم قبول عميل أو طرف مقابل دون التحقق من الهوية أو المالك الحقيقي.',
    },
    recommendation: {
      en: 'Complete KYC and beneficial-owner checks before any transaction, and log the result.',
      ar: 'أكمل التحقق من الهوية والمالك الحقيقي قبل أي معاملة، وسجّل النتيجة.',
    },
    patterns: [
      /(?:kyc|know your customer|verify the client|التحقق من العميل|اعرف عميلك)[^.\n]{0,60}(?:later|next week|not yet|لاحقاً|لم يتم|لم نتحقق)/i,
      /(?:start work|نبدأ العمل|نوقّع)[^.\n]{0,50}(?:before|قبل)[^.\n]{0,30}(?:kyc|verification|التحقق)/i,
    ],
  },
  {
    id: 'AML-03',
    category: 'aml',
    regulator: 'SAMA / UN Sanctions',
    severity: 'critical',
    title: { en: 'Sanctioned country or person referenced', ar: 'إشارة إلى دولة أو شخص تحت العقوبات' },
    description: {
      en: 'The text mentions a sanctioned jurisdiction or a person on a sanctions list. Payments or services may be prohibited.',
      ar: 'يشير النص إلى دولة خاضعة للعقوبات أو شخص في قوائم العقوبات. قد تكون المدفوعات أو الخدمات محظورة.',
    },
    recommendation: {
      en: 'Freeze the transaction, screen the parties against the sanctions list and escalate to compliance.',
      ar: 'أوقف المعاملة، وافحص الأطراف مقابل قائمة العقوبات، وارفع الأمر لإدارة الالتزام.',
    },
    patterns: [
      /(?:Iran|Syria|North Korea|Sudan|إيران|سوريا|كوريا الشمالية|السودان)/i,
      /(?:sanction(?:ed|s)? list|قائمة العقوبات|محظور دولياً)/i,
    ],
  },
  {
    id: 'BRB-01',
    category: 'bribery',
    regulator: 'Nazaha – Anti-Bribery',
    severity: 'critical',
    title: { en: 'Payment or gift to a government official', ar: 'دفعة أو هدية لمسؤول حكومي' },
    description: {
      en: 'A gift, payment or favour is offered to a public official to secure a decision. This is a criminal offence.',
      ar: 'تم عرض هدية أو دفعة أو خدمة لمسؤول حكومي لتأمين قرار. هذا جريمة.',
    },
    recommendation: {
      en: 'Stop the offer, document it and escalate to the integrity officer. Do not make the payment.',
      ar: 'أوقف العرض، ووثّقه، وارفع الأمر لمسؤول النزاهة. لا تنفّذ الدفعة.',
    },
    patterns: [
      /(?:gift|present|هدية|هدايا)[^.\n]{0,80}(?:official|ministry|government|committee|مسؤول|وزارة|حكومي|لجنة)/i,
      /(?:official|ministry|minister|inspector|committee|مسؤول|وزارة|مفتش|لجنة)[^.\n]{0,90}(?:gift|facilitation payment|bribe|هدية|تسهيل|رشوة)/i,
      /(?:facilitation payment|تسهيل|مكافأة)[^.\n]{0,50}(?:official|inspector|permit|مفتش|مسؤول|ترخيص)/i,
      /(?:commission|عمولة)[^.\n]{0,60}(?:official|employee of the client|موظف العميل)/i,
    ],
  },
  {
    id: 'BRB-02',
    category: 'bribery',
    regulator: 'Nazaha / CMA',
    severity: 'high',
    title: { en: 'Agent or consultant with no due diligence', ar: 'وكيل أو مستشار بدون فحص نزاهة' },
    description: {
      en: 'A high commission goes to an agent or consultant with no recorded due diligence or deliverable.',
      ar: 'عمولة مرتفعة تُدفع لوكيل أو مستشار دون فحص نزاهة موثق أو مخرجات واضحة.',
    },
    recommendation: {
      en: 'Run integrity due diligence, require a written scope and pay by bank transfer against invoices.',
      ar: 'نفّذ فحص نزاهة، واطلب نطاق عمل مكتوب، وادفع بتحويل بنكي مقابل فواتير.',
    },
    patterns: [
      /(?:agent|consultant|وسيط|وكيل|مستشار)[^.\n]{0,80}(?:\d{1,2}\s*%|مليون|million)/i,
      /(?:no contract|بدون عقد|بدون فحص|no due diligence)/i,
    ],
  },
  {
    id: 'CTR-01',
    category: 'contracts',
    regulator: 'Contract review',
    severity: 'high',
    title: { en: 'Unlimited liability accepted', ar: 'قبول مسؤولية غير محدودة' },
    description: {
      en: 'The company accepts unlimited or uncapped liability. One incident could exceed the contract value.',
      ar: 'تقبل الشركة مسؤولية غير محدودة. حادثة واحدة قد تتجاوز قيمة العقد.',
    },
    recommendation: {
      en: 'Add a liability cap (for example 100% of fees paid) and exclude indirect losses.',
      ar: 'أضف حداً للمسؤولية (مثلاً 100% من الأتعاب المدفوعة) واستبعد الأضرار غير المباشرة.',
    },
    patterns: [
      /(?:unlimited liability|uncapped liability|مسؤولية غير محدودة|دون حد أقصى للمسؤولية)/i,
      /(?:indemnif(?:y|ication)|تعويض)[^.\n]{0,60}(?:all losses|any and all|كافة الأضرار|جميع الخسائر)/i,
    ],
  },
  {
    id: 'CTR-02',
    category: 'contracts',
    regulator: 'Contract review',
    severity: 'medium',
    title: { en: 'Foreign law or jurisdiction', ar: 'قانون أو اختصاص أجنبي' },
    description: {
      en: 'Disputes go to a foreign court or arbitration seat. This raises cost and can conflict with Saudi law for local work.',
      ar: 'تُحال النزاعات إلى محكمة أو مركز تحكيم أجنبي. هذا يرفع التكلفة وقد يتعارض مع النظام السعودي للأعمال المحلية.',
    },
    recommendation: {
      en: 'Move the seat to the Saudi Center for Commercial Arbitration and use Saudi law for local services.',
      ar: 'انقل مقر التحكيم إلى المركز السعودي للتحكيم التجاري، وطبّق النظام السعودي على الخدمات المحلية.',
    },
    patterns: [
      /(?:laws of England|governed by the laws of|English law|قانون إنجلترا|القانون الإنجليزي)/i,
      /(?:courts? of London|DIFC|LCIA|محاكم لندن|تحكيم دبي)/i,
    ],
  },
  {
    id: 'CTR-03',
    category: 'contracts',
    regulator: 'Contract review',
    severity: 'medium',
    title: { en: 'Automatic renewal without notice', ar: 'تجديد تلقائي دون إشعار' },
    description: {
      en: 'The contract renews automatically and the exit notice period is long. Costs can continue by mistake.',
      ar: 'يتجدد العقد تلقائياً ومدة الإشعار للخروج طويلة. قد تستمر التكاليف بالخطأ.',
    },
    recommendation: {
      en: 'Shorten the notice period to 30 days and set a renewal reminder in the contract register.',
      ar: 'قلّل مدة الإشعار إلى 30 يوماً، وضع تذكيراً للتجديد في سجل العقود.',
    },
    patterns: [
      /(?:auto(?:matic(?:ally)?)?[- ]?renew|renews automatically|تجديد تلقائي|يتجدد[^.\n]{0,25}تلقائي)/i,
    ],
  },
  {
    id: 'CTR-04',
    category: 'contracts',
    regulator: 'Contract review',
    severity: 'high',
    clause: {
      label: { en: 'Confidentiality clause', ar: 'بند السرية' },
      phrases: [/confidential/i, /سرية|سري/i],
    },
    title: { en: 'No confidentiality clause', ar: 'لا يوجد بند سرية' },
    description: {
      en: 'The contract has no confidentiality clause, so shared business data is not protected.',
      ar: 'العقد لا يحتوي بند سرية، لذا لا تُحمى بيانات الأعمال المشتركة.',
    },
    recommendation: {
      en: 'Add a mutual confidentiality clause with a 5-year survival period.',
      ar: 'أضف بند سرية متبادل لمدة 5 سنوات بعد انتهاء العقد.',
    },
  },
  {
    id: 'CTR-05',
    category: 'contracts',
    regulator: 'SDAIA – PDPL (Art. 30)',
    severity: 'high',
    when: /personal data|data protection|البيانات الشخصية|بيانات شخصية|employee data|بيانات الموظفين/i,
    clause: {
      label: { en: 'Data protection / processor terms', ar: 'بند حماية البيانات' },
      // A mention of personal data is not enough. Look for real processor duties.
      phrases: [
        /breach notice|notify the controller|72 hours|72 ساعة|إشعار[^.\n]{0,25}حادث|الإبلاغ عن الحوادث/i,
        /right to audit|audit right|حق التدقيق/i,
        /delete the data|deletion on|يحذف البيانات|حذف البيانات عند/i,
      ],
    },
    title: { en: 'No data protection terms', ar: 'لا توجد شروط لحماية البيانات' },
    description: {
      en: 'The vendor processes personal data, but the contract has no processor obligations, breach notice or audit right.',
      ar: 'يعالج المورد بيانات شخصية، لكن العقد لا يضع التزامات المعالج ولا إشعار الحوادث ولا حق التدقيق.',
    },
    recommendation: {
      en: 'Add PDPL processor clauses: purpose limit, breach notice in 72 hours, audit right, deletion on exit.',
      ar: 'أضف بنود معالج البيانات وفق النظام: تحديد الغرض، إشعار الحوادث خلال 72 ساعة، حق التدقيق، الحذف عند الانتهاء.',
    },
  },
  {
    id: 'CTR-06',
    category: 'contracts',
    regulator: 'Contract review',
    severity: 'low',
    clause: {
      label: { en: 'Termination clause', ar: 'بند الإنهاء' },
      phrases: [/terminat/i, /إنهاء|فسخ/i],
    },
    title: { en: 'No termination clause', ar: 'لا يوجد بند إنهاء' },
    description: {
      en: 'The contract has no exit terms, so ending the service is unclear.',
      ar: 'العقد لا يحدد شروط الخروج، لذا إنهاء الخدمة غير واضح.',
    },
    recommendation: {
      en: 'Add termination for convenience with 30 days notice and a handover obligation.',
      ar: 'أضف إنهاء للمصلحة بإشعار 30 يوماً والتزاماً بالتسليم.',
    },
  },
  {
    id: 'LBR-01',
    category: 'labor',
    regulator: 'MHRSD – Labor Law',
    severity: 'high',
    title: { en: 'Probation exceeds 90 days', ar: 'فترة تجربة تتجاوز 90 يوماً' },
    description: {
      en: 'The probation period is longer than 90 days, which exceeds the limit in the Saudi Labor Law.',
      ar: 'فترة التجربة أطول من 90 يوماً، وهذا يتجاوز الحد في نظام العمل السعودي.',
    },
    recommendation: {
      en: 'Limit probation to 90 days and update the offer letter template.',
      ar: 'حدّد فترة التجربة بـ 90 يوماً وحدّث نموذج عرض العمل.',
    },
    patterns: [
      /(?:probation|under trial|فترة التجربة|تحت التجربة)[^.\n]{0,40}(?:180|120|6 months|six months|ستة أشهر|180 يوماً)/i,
    ],
  },
  {
    id: 'LBR-02',
    category: 'labor',
    regulator: 'MHRSD – Labor Law',
    severity: 'medium',
    title: { en: 'Annual leave below 21 days', ar: 'إجازة سنوية أقل من 21 يوماً' },
    description: {
      en: 'Annual leave is below the statutory minimum of 21 days.',
      ar: 'الإجازة السنوية أقل من الحد النظامي 21 يوماً.',
    },
    recommendation: {
      en: 'Set annual leave to 21 days, or 30 days after five years of service.',
      ar: 'اجعل الإجازة السنوية 21 يوماً، أو 30 يوماً بعد خمس سنوات خدمة.',
    },
    patterns: [
      /(?:annual leave|الإجازة السنوية|إجازة سنوية)[^.\n]{0,40}(?:15|18|15 days|15 يوماً)/i,
    ],
  },
  {
    id: 'LBR-03',
    category: 'labor',
    regulator: 'MHRSD – Labor Law',
    severity: 'high',
    title: { en: 'Unpaid overtime', ar: 'عمل إضافي غير مدفوع' },
    description: {
      en: 'Overtime is expected with no pay or time off. Overtime must be paid at 150% of the normal rate.',
      ar: 'يُتوقع عمل إضافي دون مقابل أو بديل. يجب دفع الأجر الإضافي بنسبة 150% من الأجر العادي.',
    },
    recommendation: {
      en: 'Pay overtime or give approved time off, and record hours in the HR system.',
      ar: 'ادفع الأجر الإضافي أو امنح إجازة بديلة معتمدة، وسجّل الساعات في نظام الموارد البشرية.',
    },
    patterns: [
      /(?:unpaid overtime|without extra pay|(?:ال)?عمل (?:ال)?إضافي[^.\n]{0,20}بدون مقابل|بدون أجر إضافي|ساعات إضافية غير مدفوعة)/i,
      /(?:work weekends|العمل في نهاية الأسبوع)[^.\n]{0,40}(?:no pay|بدون مقابل|غير مدفوع)/i,
    ],
  },
  {
    id: 'ZAT-01',
    category: 'tax',
    regulator: 'ZATCA – E-Invoicing',
    severity: 'high',
    title: { en: 'Invoice without a VAT number', ar: 'فاتورة بدون رقم ضريبي' },
    description: {
      en: 'The invoice has no VAT registration number. ZATCA requires the seller VAT number on every tax invoice.',
      ar: 'الفاتورة لا تحتوي الرقم الضريبي. هيئة الزكاة والضريبة والجمارك تطلب رقم المورد الضريبي في كل فاتورة ضريبية.',
    },
    recommendation: {
      en: 'Add seller and buyer VAT numbers, issue the invoice through the e-invoicing system and keep the QR code.',
      ar: 'أضف الرقم الضريبي للبائع والمشتري، وأصدر الفاتورة عبر نظام الفوترة الإلكترونية، واحفظ رمز QR.',
    },
    patterns: [
      /(?:invoice|فاتورة)[^.\n]{0,80}(?:no vat|without vat number|بدون رقم ضريبي|لا يوجد رقم ضريبي)/i,
      /(?:paper invoice|فاتورة ورقية|فاتورة يدوية)/i,
    ],
  },
  {
    id: 'REC-01',
    category: 'records',
    regulator: 'Companies Law / ZATCA',
    severity: 'medium',
    title: { en: 'Records destroyed too early', ar: 'إتلاف السجلات قبل المدة' },
    description: {
      en: 'Records are deleted before the retention period. Accounting and contract records must be kept for 10 years.',
      ar: 'تُحذف السجلات قبل انتهاء مدة الحفظ. يجب حفظ السجلات المحاسبية والعقود 10 سنوات.',
    },
    recommendation: {
      en: 'Stop the deletion, extend retention to 10 years and use a legal hold on open matters.',
      ar: 'أوقف الحذف، ومدّد الحفظ إلى 10 سنوات، وطبّق حفظاً قانونياً على الملفات المفتوحة.',
    },
    patterns: [
      /(?:delete|destroy|shred|حذف|إتلاف|نعدم)[^.\n]{0,60}(?:after (?:one|two|3|6) years?|بعد سنة|بعد عامين|بعد 3 سنوات)/i,
    ],
  },
  {
    id: 'REC-02',
    category: 'records',
    regulator: 'NCA ECC / PDPL',
    severity: 'high',
    title: { en: 'Confidential data sent to a personal account', ar: 'إرسال بيانات سرية لحساب شخصي' },
    description: {
      en: 'Work files are sent to a personal email, phone or cloud drive outside company control.',
      ar: 'تُرسل ملفات العمل إلى بريد شخصي أو جوال أو سحابة خارج سيطرة الشركة.',
    },
    recommendation: {
      en: 'Restore the files, remove them from the personal account and block external forwarding.',
      ar: 'أعد الملفات، واحذفها من الحساب الشخصي، وأوقف التحويل الخارجي.',
    },
    patterns: [
      /(?:personal (?:email|gmail|drive|phone)|بريدي الشخصي|إيميلي الشخصي|جوال خاص|واتساب)/i,
      /(?:send (?:it|the file|the data) to my (?:gmail|personal)|أرسل[^.\n]{0,30}لجوالي)/i,
    ],
  },
  {
    id: 'REC-03',
    category: 'records',
    regulator: 'Contract review',
    severity: 'low',
    title: { en: 'No record of the decision', ar: 'لا يوجد سجل للقرار' },
    description: {
      en: 'A decision or approval is described with no written record, owner or date.',
      ar: 'تم ذكر قرار أو موافقة دون سجل مكتوب أو مسؤول أو تاريخ.',
    },
    recommendation: {
      en: 'Record the approval in the system of record with the approver name and date.',
      ar: 'سجّل الموافقة في النظام الرسمي مع اسم المعتمِد والتاريخ.',
    },
    patterns: [
      /(?:approved verbally|verbal approval|by phone|موافق[ةه][^.\n]{0,40}شفهي|شفهي[^.\n]{0,30}موافق[ةه]|بالهاتف|اتفقنا شفهياً)/i,
    ],
  },
  {
    id: 'PDPL-04',
    category: 'privacy',
    regulator: 'SDAIA – PDPL (Art. 6)',
    severity: 'high',
    title: { en: 'Sensitive data used without explicit consent', ar: 'استخدام بيانات حساسة دون موافقة صريحة' },
    description: {
      en: 'Health, biometric or genetic data is shared or collected with no explicit consent. PDPL treats this data as sensitive and needs a clear basis.',
      ar: 'تُشارك أو تُجمع بيانات صحية أو حيوية أو جينية دون موافقة صريحة. النظام يعتبر هذه البيانات حساسة ويطلب أساساً واضحاً.',
    },
    recommendation: {
      en: 'Get explicit consent, limit the recipients and record the legal basis before any further sharing.',
      ar: 'احصل على موافقة صريحة، وحدّد الجهات المستلمة، ووثّق الأساس النظامي قبل أي مشاركة أخرى.',
    },
    patterns: [
      /(?:share|مشاركة|نشارك)[^.\n]{0,40}(?:health|medical|biometric|genetic|health data|بيانات صحية|بيانات طبية|بصمة|بيانات جينية)[^.\n]{0,60}(?:without|بدون|دون)[^.\n]{0,20}(?:consent|موافقة)/i,
      /(?:health data|medical records|biometric|fingerprint|بيانات صحية|بيانات طبية|بصمة|بيانات جينية)[^.\n]{0,80}(?:without|بدون|دون)[^.\n]{0,20}(?:consent|موافقة)/i,
    ],
  },
  {
    id: 'AML-04',
    category: 'aml',
    regulator: 'SAMA – AML/CFT (tipping-off)',
    severity: 'critical',
    title: { en: 'Suspicious transaction not reported', ar: 'عملية مشتبه بها لم تُبلَّغ' },
    description: {
      en: 'A suspicious transaction is described, but the report is delayed, skipped or the client is told about the review. Both are offences under the AML Law.',
      ar: 'تم ذكر عملية مشتبه بها، لكن البلاغ مؤجل أو متروك أو أُخبر العميل بالمراجعة. الأمران مخالفة لنظام مكافحة غسل الأموال.',
    },
    recommendation: {
      en: 'File the suspicious transaction report at once and keep the review confidential. Do not tell the client.',
      ar: 'قدّم بلاغ العملية المشتبه بها فوراً، وحافظ على سرية المراجعة. لا تُبلغ العميل.',
    },
    patterns: [
      /suspicious[^.\n]{0,80}(?:will not report|not report|لم نبلغ|لن نبلغ|لا نبلغ)/i,
      /(?:suspicious (?:transaction|activity)|عملية مشتبه بها)[^.\n]{0,120}(?:next week|later|لاحقاً|مؤجل)/i,
      /(?:do not tell the client|don't tell the client|لا نخبر العميل|لا نبلغ العميل)/i,
    ],
  },
  {
    id: 'LBR-04',
    category: 'labor',
    regulator: 'MHRSD – Labor Law (Art. 84)',
    severity: 'high',
    title: { en: 'End-of-service benefit not paid', ar: 'مكافأة نهاية الخدمة غير مصروفة' },
    description: {
      en: 'The end-of-service benefit is cancelled or reduced below the Labor Law rate. The benefit is a statutory right after the end of the contract.',
      ar: 'أُلغيت مكافأة نهاية الخدمة أو خُفّضت عن الحد النظامي. المكافأة حق نظامي بعد انتهاء العقد.',
    },
    recommendation: {
      en: 'Calculate the benefit as half a month per year for the first five years, then one month per year, and pay it on exit.',
      ar: 'احسب المكافأة نصف شهر عن كل سنة من الخمس الأولى، وشهراً عن كل سنة بعدها، واصرفها عند انتهاء العلاقة.',
    },
    patterns: [
      /(?:end[- ]of[- ]service|نهاية الخدمة)[^.\n]{0,60}(?:not (?:be )?paid|will not pay|لم تُصرف|لن تُصرف|بدون)/i,
      /(?:will not pay|لن نصرف|لن ندفع)[^.\n]{0,40}(?:end[- ]of[- ]service|نهاية الخدمة)/i,
      /(?:resignation|استقالة)[^.\n]{0,60}(?:no (?:benefit|entitlement)|بدون مكافأة|لا يستحق)/i,
    ],
  },
  {
    id: 'LBR-05',
    category: 'labor',
    regulator: 'MHRSD – Wage Protection',
    severity: 'high',
    title: { en: 'Wages delayed or withheld', ar: 'تأخير الرواتب أو حجبها' },
    description: {
      en: 'Salaries are late or held back. The Wage Protection Program requires payment on the agreed date through the approved bank system.',
      ar: 'تأخرت الرواتب أو حُجبت. برنامج حماية الأجور يفرض الصرف في الموعد المتفق عليه عبر النظام البنكي المعتمد.',
    },
    recommendation: {
      en: 'Pay the wages on time through Mudad, clear the arrears and record the reason for any delay.',
      ar: 'اصرف الرواتب في وقتها عبر مدد، وسدّ المتأخرات، ووثّق سبب أي تأخير.',
    },
    patterns: [
      /(?:salar(?:y|ies)|wages|رواتب|الراتب|الأجور)[^.\n]{0,50}(?:delay(?:ed)?|late|overdue|تأخير|متأخرة|متأخر|لم تُصرف)/i,
      /(?:withhold|نحجب|نؤجل|نؤخر)[^.\n]{0,40}(?:wages?|salar(?:y|ies)|الرواتب|الأجور)/i,
    ],
  },
  {
    id: 'LBR-06',
    category: 'labor',
    regulator: 'MHRSD / Jawazat',
    severity: 'high',
    title: { en: 'Work with an expired iqama or permit', ar: 'عمل بإقامة أو رخصة منتهية' },
    description: {
      en: 'A worker is employed with an expired iqama or work permit. This creates fines and blocks the company in Qiwa.',
      ar: 'يعمل موظف بإقامة أو رخصة عمل منتهية. هذا يسبب غرامات ويوقف خدمات المنشأة في قوى.',
    },
    recommendation: {
      en: 'Stop the work until the permit is renewed, then record the new expiry date in the HR system.',
      ar: 'أوقف العمل حتى تجديد الرخصة، ثم سجّل تاريخ الانتهاء الجديد في نظام الموارد البشرية.',
    },
    patterns: [
      /(?:expired|منتهية|منتهي)[^.\n]{0,30}(?:iqama|إقامة|work permit|رخصة عمل)/i,
      /(?:iqama|إقامة|residence permit|work permit|رخصة عمل)[^.\n]{0,40}(?:expired|منتهية|منتهي)/i,
      /(?:works?|يعمل|يشتغل)[^.\n]{0,40}(?:without (?:a )?(?:valid )?(?:iqama|work permit)|بدون إقامة|بدون رخصة عمل)/i,
    ],
  },
  {
    id: 'ZAT-02',
    category: 'tax',
    regulator: 'ZATCA – E-Invoicing (QR)',
    severity: 'medium',
    title: { en: 'E-invoice without a QR code or integration', ar: 'فاتورة إلكترونية بدون رمز QR أو ربط' },
    description: {
      en: 'The invoice has no QR code, or the system is not linked to ZATCA. The e-invoicing rules require both, by phase.',
      ar: 'الفاتورة بلا رمز QR، أو النظام غير مربوط بهيئة الزكاة والضريبة والجمارك. لائحة الفوترة تطلب الأمرين حسب المرحلة.',
    },
    recommendation: {
      en: 'Issue the invoice from a ZATCA-integrated system with the QR code, the UUID and the cryptographic stamp.',
      ar: 'أصدر الفاتورة من نظام مربوط بالهيئة يحمل رمز QR والمعرّف والختم التشفيري.',
    },
    patterns: [
      /(?:invoice|فاتورة)[^.\n]{0,80}(?:no qr|without (?:a )?qr|بدون رمز|دون رمز الاستجابة|لا يوجد رمز)/i,
      /(?:e-?invoic(?:e|ing)|الفوترة الإلكترونية|فاتورة إلكترونية)[^.\n]{0,60}(?:not integrated|not linked|غير مرتبط|لم نربط|بدون ربط|خارج النظام)/i,
    ],
  },
  {
    id: 'CMP-01',
    category: 'competition',
    regulator: 'GAC – Competition Law',
    severity: 'critical',
    title: { en: 'Price fixing or bid rigging with a competitor', ar: 'تحديد أسعار أو تواطؤ في المناقصات مع منافس' },
    description: {
      en: 'The text describes an agreement with a competitor on prices, tenders or market sharing. These are hard-core competition offences.',
      ar: 'يشير النص إلى اتفاق مع منافس على الأسعار أو المناقصات أو تقسيم السوق. هذه أخطر مخالفات نظام المنافسة.',
    },
    recommendation: {
      en: 'Stop the contact, keep the records and get legal advice before any further discussion with the competitor.',
      ar: 'أوقف التواصل، واحفظ السجلات، واحصل على رأي نظامي قبل أي نقاش آخر مع المنافس.',
    },
    patterns: [
      /(?:agree|agreed|اتفق|اتفقنا|ننسق|تنسيق)[^.\n]{0,45}(?:split the (?:tender|bid)|bid rigging|تقسيم المناقصات|تقاسم السوق|not to compete|عدم المنافسة)/i,
      /(?:competitor|منافس)[^.\n]{0,60}(?:fix(?:ed)? (?:the )?price|price fixing|raise the price|نحدد السعر|نرفع السعر|تحديد الأسعار)/i,
      /(?:competitor|منافس)[^.\n]{0,50}(?:exchange (?:our )?prices|نتبادل الأسعار|نشارك الأسعار)/i,
    ],
  },
  {
    id: 'CMP-02',
    category: 'competition',
    regulator: 'GAC – Merger Control',
    severity: 'high',
    title: { en: 'Deal closed before merger approval', ar: 'إتمام صفقة قبل موافقة الاندماج' },
    description: {
      en: 'The company plans to sign or close an acquisition before notifying the General Authority for Competition. Economic concentration needs prior review above the thresholds.',
      ar: 'تخطط الشركة للتوقيع أو الإغلاق قبل إبلاغ الهيئة العامة للمنافسة. التركيز الاقتصادي يحتاج مراجعة مسبقة عند تجاوز الحدود.',
    },
    recommendation: {
      en: 'File the economic concentration request first, and hold the closing until the authority clears the deal.',
      ar: 'قدّم طلب التركيز الاقتصادي أولاً، وأجّل الإغلاق حتى موافقة الهيئة.',
    },
    patterns: [
      /(?:sign|close the deal|acquisition|merger|نوقّع|نكمل الصفقة|استحواذ|اندماج)[^.\n]{0,80}(?:before|قبل|without|بدون)[^.\n]{0,40}(?:General Authority for Competition|GAC|merger approval|موافقة الهيئة|إبلاغ الهيئة)/i,
      /(?:General Authority for Competition|الهيئة العامة للمنافسة)[^.\n]{0,80}(?:after (?:the )?(?:signing|closing)|بعد التوقيع|بعد الإغلاق)/i,
    ],
  },
  {
    id: 'COR-01',
    category: 'corporate',
    regulator: 'MCI – Anti-Commercial Concealment',
    severity: 'critical',
    title: { en: 'Commercial concealment (front partner)', ar: 'تستر تجاري (شريك صوري)' },
    description: {
      en: 'A Saudi name holds the licence while another person runs and funds the business for a fee. This is commercial concealment and carries penalties.',
      ar: 'يظهر اسم سعودي في الترخيص بينما يدير شخص آخر النشاط ويموّله مقابل مبلغ. هذا تستر تجاري عليه عقوبات.',
    },
    recommendation: {
      en: 'Stop the arrangement, correct the ownership records and get legal advice before any new activity.',
      ar: 'أوقف الترتيب، وصحّح سجلات الملكية، واحصل على رأي نظامي قبل أي نشاط جديد.',
    },
    absent: [/prohibit|محظور|يحظر|لا يجوز|policy prohibits/i],
    patterns: [
      /(?:commercial concealment|التستر التجاري|تستر تجاري)/i,
      /(?:in the name of a Saudi (?:citizen|national)|باسم مواطن سعودي|باسم شريك سعودي)[^.\n]{0,60}(?:fee|مقابل|percent|%|مبلغ)/i,
      /(?:nominee shareholder|شريك صوري|شريك بالاسم)/i,
    ],
  },
  {
    id: 'COR-02',
    category: 'corporate',
    regulator: 'MISA – Investment Law',
    severity: 'medium',
    title: { en: 'Foreign activity without an investment licence', ar: 'نشاط أجنبي بدون ترخيص استثمار' },
    description: {
      en: 'A foreign investor or company carries on a licensed activity with no MISA investment licence or sector approval.',
      ar: 'يمارس مستثمر أو شركة أجنبية نشاطاً مرخصاً دون ترخيص استثمار من الوزارة أو موافقة القطاع.',
    },
    recommendation: {
      en: 'Check the activity list, obtain the investment licence and the sector approval before the work starts.',
      ar: 'راجع قائمة الأنشطة، واحصل على ترخيص الاستثمار وموافقة القطاع قبل بدء العمل.',
    },
    patterns: [
      /(?:foreign (?:investor|company|partner)|مستثمر[^.\n]{0,15}أجنبي|شركة[^.\n]{0,10}أجنبية)[^.\n]{0,80}(?:without (?:a )?(?:MISA )?licen[cs]e|بدون ترخيص|دون ترخيص)/i,
      /(?:operate|نعمل|نمارس)[^.\n]{0,40}(?:before|قبل)[^.\n]{0,40}(?:investment licen[cs]e|ترخيص الاستثمار)/i,
    ],
  },
];

export function severityWeight(severity) {
  return SEVERITY_WEIGHT[severity] || 0;
}

export function scoreFindings(findings) {
  let score = 0;
  const seen = new Set();
  for (const f of findings) {
    if (seen.has(f.rule_id)) continue;
    seen.add(f.rule_id);
    score += severityWeight(f.severity);
  }
  return Math.min(100, score);
}

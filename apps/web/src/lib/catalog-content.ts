/**
 * Editorial content for the catalog.
 *
 * The API owns what is for sale: names, prices, options, stock, reviews. This
 * file owns the copy that describes it: the one-line tagline, the three things
 * that matter about each product, and the specification table. Keeping it here
 * means the product page reads like a real listing without inventing API fields
 * that nothing else uses.
 */

export type ProductContent = {
  tagline: string;
  highlights: string[];
  specs: Array<[string, string]>;
};

const warranty: [string, string] = ['الضمان', 'سنة ضمان الوكيل'];
const box: [string, string] = ['ما في العلبة', 'المنتج، كابل USB-C، دليل سريع'];

export const productContent: Record<string, ProductContent> = {
  'nexa-buds-pro': {
    tagline: 'عزل ضجيج نشط، وصوت نضيف طول اليوم.',
    highlights: [
      'عزل ضجيج نشط حتى ٤٢ ديسيبل مع وضع شفافية',
      '٨ ساعات سماع متواصل و٣٢ ساعة مع العلبة',
      'مقاومة للعرق والرشاش IPX4',
    ],
    specs: [
      ['الموديل', 'Nexa Buds Pro (2026)'],
      ['الاتصال', 'بلوتوث 5.3، مدى ١٠ متر'],
      ['البطارية', '٨ ساعات / ٣٢ ساعة مع العلبة'],
      ['الشحن', 'USB-C، ساعة سماع في ٥ دقايق'],
      ['المقاومة', 'IPX4'],
      ['الميكروفون', '٤ ميكروفونات بعزل ضجيج المكالمات'],
      ['الوزن', '٤.٨ جرام للسماعة'],
      box,
      warranty,
    ],
  },
  'nexa-buds-air': {
    tagline: 'إيربودز خفيفة، سعرها في المتناول.',
    highlights: ['وزن ٤.٢ جرام للسماعة', '٢٤ ساعة استخدام مع العلبة', 'اتصال بلوتوث 5.3 ثابت'],
    specs: [
      ['الموديل', 'Nexa Buds Air'],
      ['الاتصال', 'بلوتوث 5.3'],
      ['البطارية', '٦ ساعات / ٢٤ ساعة مع العلبة'],
      ['الشحن', 'USB-C'],
      ['المقاومة', 'IPX4'],
      ['الوزن', '٤.٢ جرام للسماعة'],
      box,
      warranty,
    ],
  },
  'nexa-studio-over-ear': {
    tagline: 'سماعة استوديو للسمع الطويل.',
    highlights: ['درايفرات ٤٠ مم بصوت متوازن', '٦٠ ساعة تشغيل على الشحنة', 'بلوتوث أو كابل USB-C وجاك 3.5'],
    specs: [
      ['الموديل', 'Nexa Studio Over-Ear'],
      ['الدرايفر', '٤٠ مم، استجابة ٢٠ هرتز – ٢٠ كيلوهرتز'],
      ['الاتصال', 'بلوتوث 5.2، كابل USB-C، جاك 3.5 مم'],
      ['البطارية', '٦٠ ساعة'],
      ['الوزن', '٢٦٨ جرام'],
      ['الوسادات', 'جلد صناعي قابل للتبديل'],
      box,
      warranty,
    ],
  },
  'nexa-speaker-mini': {
    tagline: 'صوت أكبر من حجمه، وبيتحمل الماء.',
    highlights: ['٢٠ وات بصوت ستيريو', '١٨ ساعة تشغيل', 'مقاوم للماء IPX7'],
    specs: [
      ['الموديل', 'Nexa Speaker Mini'],
      ['القدرة', '٢٠ وات'],
      ['البطارية', '١٨ ساعة'],
      ['المقاومة', 'IPX7'],
      ['الاتصال', 'بلوتوث 5.3، ربط سبيكرين مع بعض'],
      ['الوزن', '٥٤٠ جرام'],
      box,
      warranty,
    ],
  },
  'nexa-watch-s2': {
    tagline: 'شاشة دايماً شغالة، وبطارية ١٤ يوم.',
    highlights: ['شاشة AMOLED ١.٤ بوصة', 'متابعة النبض والأكسجين والنوم', 'بطارية ١٤ يوم ومقاومة 5ATM'],
    specs: [
      ['الموديل', 'Nexa Watch S2'],
      ['الشاشة', 'AMOLED ١.٤ بوصة، ٤٦٦×٤٦٦'],
      ['الحساسات', 'نبض القلب، أكسجين الدم، تسارع، جيروسكوب'],
      ['البطارية', '١٤ يوم استخدام عادي'],
      ['المقاومة', '5ATM'],
      ['الاتصال', 'بلوتوث 5.2، GPS مدمج'],
      ['التوافق', 'أندرويد ٨+ و iOS ١٣+'],
      warranty,
    ],
  },
  'nexa-band-3': {
    tagline: 'بياند خفيفة تنسيها على إيدك.',
    highlights: ['وزن ٢٤ جرام', 'بطارية ١٢ يوم', 'سوار سيليكون بيتبدل من غير أدوات'],
    specs: [
      ['الموديل', 'Nexa Band 3'],
      ['الشاشة', '١.٦ بوصة AMOLED'],
      ['الحساسات', 'نبض القلب، أكسجين الدم، خطوات'],
      ['البطارية', '١٢ يوم'],
      ['المقاومة', '5ATM'],
      ['الوزن', '٢٤ جرام'],
      warranty,
    ],
  },
  'nexa-power-20k': {
    tagline: 'تشحن اللابتوب والموبايل مرة واحدة.',
    highlights: ['٢٠٠٠٠ مللي أمبير بشحن ٤٥ وات', 'مخرجين USB-C في نفس الوقت', 'شحن كامل في ساعتين'],
    specs: [
      ['الموديل', 'Nexa Power 20K'],
      ['السعة', '٢٠٠٠٠ مللي أمبير / ٧٤ وات ساعة'],
      ['القدرة', '٤٥ وات كحد أقصى'],
      ['المخارج', '٢× USB-C، ١× USB-A'],
      ['الشحن الكامل', 'ساعتين بشاحن ٤٥ وات'],
      ['الوزن', '٤١٠ جرام'],
      warranty,
    ],
  },
  'nexa-gan-65': {
    tagline: 'شاحن واحد للابتوب والموبايل والتابلت.',
    highlights: ['٦٥ وات بتقنية GaN', '٣ مخارج في نفس الوقت', 'بيشتغل من ١١٠ لـ٢٤٠ فولت'],
    specs: [
      ['الموديل', 'Nexa GaN 65W'],
      ['القدرة', '٦٥ وات'],
      ['المخارج', '٢× USB-C، ١× USB-A'],
      ['الجهد', '١١٠–٢٤٠ فولت'],
      ['الحماية', 'حماية من السخونة والتماس والتيار الزايد'],
      ['الوزن', '١٢٠ جرام'],
      warranty,
    ],
  },
  'nexa-charge-pad': {
    tagline: 'تلات أجهزة على قاعدة واحدة.',
    highlights: ['شحن لاسلكي ١٥ وات للموبايل', 'تشحن الموبايل والساعة والسماعة مع بعض', 'حماية من السخونة الزيادة'],
    specs: [
      ['الموديل', 'Nexa Charge Pad 3-in-1'],
      ['القدرة', '١٥ وات للموبايل + ٥ وات للساعة + ٥ وات للسماعة'],
      ['الاتصال', 'MagSafe وأي جهاز Qi'],
      ['الشحن', 'USB-C ٣٠ وات'],
      ['الوزن', '٣٢٠ جرام'],
      warranty,
    ],
  },
  'nexa-cable-usbc': {
    tagline: 'كابل مضفّر بيتحمل الشيل اليومي.',
    highlights: ['شحن حتى ١٠٠ وات', 'نقل بيانات ٤٨٠ ميجابت', 'مختبر على ١٠٠٠٠ وصل وفصل'],
    specs: [
      ['الموديل', 'Nexa Cable USB-C'],
      ['الطول', '١ أو ٢ متر'],
      ['القدرة', '١٠٠ وات (20V/5A)'],
      ['نقل البيانات', 'USB 2.0 — ٤٨٠ ميجابت'],
      ['الخامة', 'نايلون مضفّر ورأس ألومنيوم'],
      warranty,
    ],
  },
  'nexa-hub-7': {
    tagline: 'سبعة منافذ من فتحة واحدة.',
    highlights: ['HDMI بدقة 4K عند ٦٠ هرتز', 'قارئ كارت SD وmicroSD', 'جسم ألومنيوم بيساعد التبريد'],
    specs: [
      ['الموديل', 'Nexa Hub 7'],
      ['المنافذ', 'HDMI 4K@60، ٢× USB 3.0، SD، microSD، إيثرنت، USB-C'],
      ['الشبكة', 'جيجابت إيثرنت'],
      ['الشحن', 'USB-C PD حتى ١٠٠ وات'],
      ['التوافق', 'ويندوز، ماك، آيباد'],
      warranty,
    ],
  },
  'nexa-grip-ring': {
    tagline: 'حامل وستاند في حلقة واحدة.',
    highlights: ['بتتلزق على الموبايل أو الجراب', 'مغناطيس بيتثبت على القواعد', 'بتشتغل ستاند على الترابيزة'],
    specs: [
      ['الموديل', 'Nexa Grip Ring'],
      ['الخامة', 'ألومنيوم ومغناطيس N52'],
      ['التوافق', 'كل الموبايلات، ومغناطيس مع MagSafe'],
      ['الوزن', '٢٢ جرام'],
      warranty,
    ],
  },
  'nexa-cam-indoor': {
    tagline: 'تشوف البيت وانت بره.',
    highlights: ['دقة 2K ودوران ٣٦٠ درجة', 'رؤية ليلية حتى ١٠ متر', 'تنبيهات حركة وصوت على الموبايل'],
    specs: [
      ['الموديل', 'Nexa Cam Indoor'],
      ['الدقة', '2K (2304×1296)'],
      ['الدوران', '٣٦٠ درجة أفقي، ١٠٦ درجة رأسي'],
      ['الرؤية الليلية', 'حتى ١٠ متر'],
      ['التخزين', 'كارت microSD حتى ١٢٨ جيجا'],
      ['الاتصال', 'واي فاي 2.4 جيجا'],
      warranty,
    ],
  },
  'nexa-plug-mini': {
    tagline: 'تشغّل أي جهاز من موبايلك.',
    highlights: ['جدولة تشغيل وإطفاء', 'قراءة استهلاك الكهرباء', 'شغال مع أليكسا وجوجل'],
    specs: [
      ['الموديل', 'Nexa Plug Mini'],
      ['الحمل الأقصى', '١٦ أمبير / ٣٦٨٠ وات'],
      ['الاتصال', 'واي فاي 2.4 جيجا'],
      ['المساعدات', 'أليكسا، جوجل أسيستنت'],
      ['الوزن', '٨٠ جرام'],
      warranty,
    ],
  },
};

/** One representative product render per category, for the category tiles. */
export const categoryArt: Record<string, { image: string; caption: string }> = {
  audio: { image: '/img/products/nexa-studio-over-ear.svg', caption: 'سماعات وإيربودز' },
  wearables: { image: '/img/products/nexa-watch-s2.svg', caption: 'ساعات وبياندات' },
  chargers: { image: '/img/products/nexa-gan-65.svg', caption: 'شواحن وقواعد' },
  'power-banks': { image: '/img/products/nexa-power-20k.svg', caption: 'بطاريات متنقلة' },
  speakers: { image: '/img/products/nexa-speaker-mini.svg', caption: 'سبيكرات' },
  accessories: { image: '/img/products/nexa-hub-7.svg', caption: 'كابلات وموزعات' },
  'smart-home': { image: '/img/products/nexa-cam-indoor.svg', caption: 'كاميرات ومقابس' },
};

/** The accessory lineup the editorial banner shows. */
export const editorialPicks = ['nexa-gan-65', 'nexa-cable-usbc', 'nexa-grip-ring'];

export function contentFor(slug: string): ProductContent {
  return (
    productContent[slug] ?? {
      tagline: '',
      highlights: [],
      specs: [],
    }
  );
}

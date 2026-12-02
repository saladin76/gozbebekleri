/**
 * Presentation-only details for the "make an impact" builder: the girl's name per
 * region, the line she says when a need is added, each need's petal colour, and
 * where each region sits on the illustrated map. Keyed by the default region and
 * need keys; anything the dashboard adds later falls back gracefully.
 * No database fields — the stored config is untouched.
 */

type L = Record<string, string>;

const pick = (text: L | undefined, locale: string) => (text ? text[locale] || text.en || text.ar || "" : "");

export const IMPACT_GIRLS: Record<string, L> = {
  gaza: { ar: "سلمى", en: "Salma", tr: "Selma", fr: "Salma", de: "Salma", es: "Salma", pt: "Salma", id: "Salma" },
  quds: { ar: "مريم", en: "Maryam", tr: "Meryem", fr: "Maryam", de: "Maryam", es: "Maryam", pt: "Maryam", id: "Maryam" },
  sudan: { ar: "آمنة", en: "Amina", tr: "Emine", fr: "Amina", de: "Amina", es: "Amina", pt: "Amina", id: "Aminah" },
  yemen: { ar: "بلقيس", en: "Balqis", tr: "Belkıs", fr: "Balqis", de: "Balqis", es: "Balqis", pt: "Balqis", id: "Balqis" },
  syria: { ar: "ياسمين", en: "Yasmin", tr: "Yasemin", fr: "Yasmine", de: "Yasmin", es: "Yasmín", pt: "Yasmin", id: "Yasmin" },
};

export const girlName = (regionKey: string, locale: string) => pick(IMPACT_GIRLS[regionKey], locale);

/** Petal colours of the logo, one per default need. */
export const NEED_COLORS: Record<string, string> = {
  clothing: "#B42062",
  food: "#F5A51F",
  water: "#2582C4",
  milk: "#0862AA",
  shelter: "#ED6422",
  education: "#43245E",
  medicine: "#B21E2C",
  psych: "#1F8F42",
};
const FALLBACK_COLORS = ["#0862AA", "#43245E", "#ED6422", "#F5A51F", "#2582C4", "#B42062", "#1F8F42", "#B21E2C"];
export const needColor = (key: string, index: number) => NEED_COLORS[key] ?? FALLBACK_COLORS[index % FALLBACK_COLORS.length];

/** Logo petal image for each need (the rose fills in as needs are picked). */
export const NEED_PETALS: Record<string, string> = {
  clothing: "magenta",
  food: "yellow",
  water: "sky",
  milk: "blue",
  shelter: "orange",
  education: "purple",
  medicine: "red",
  psych: "green",
};
export const PETAL_ROOT = "/impact/petals";

/** What the girl says when a need is added. */
export const NEED_LINES: Record<string, L> = {
  clothing: {
    ar: "ملابس دافئة وحذاء جديد. شكرًا لك",
    en: "Warm clothes and new shoes. Thank you!",
    tr: "Sıcak giysiler ve yeni ayakkabılar. Teşekkürler!",
    fr: "Des habits chauds et de nouvelles chaussures. Merci !",
    de: "Warme Kleidung und neue Schuhe. Danke!",
    es: "Ropa abrigada y zapatos nuevos. ¡Gracias!",
    pt: "Roupas quentes e sapatos novos. Obrigada!",
    id: "Pakaian hangat dan sepatu baru. Terima kasih!",
  },
  food: {
    ar: "وجبة ساخنة اليوم، الحمد لله",
    en: "A hot meal today, thank God",
    tr: "Bugün sıcak bir yemek, Allah'a şükür",
    fr: "Un repas chaud aujourd’hui, Dieu merci",
    de: "Heute eine warme Mahlzeit, Gott sei Dank",
    es: "Una comida caliente hoy, gracias a Dios",
    pt: "Uma refeição quente hoje, graças a Deus",
    id: "Makanan hangat hari ini, alhamdulillah",
  },
  water: {
    ar: "ماء نظيف نشربه كل يوم",
    en: "Clean water to drink every day",
    tr: "Her gün içebileceğimiz temiz su",
    fr: "De l’eau propre à boire chaque jour",
    de: "Sauberes Wasser für jeden Tag",
    es: "Agua limpia para beber cada día",
    pt: "Água limpa para beber todos os dias",
    id: "Air bersih untuk diminum setiap hari",
  },
  milk: {
    ar: "حليب لأخي الصغير",
    en: "Milk for my little brother",
    tr: "Küçük kardeşim için süt",
    fr: "Du lait pour mon petit frère",
    de: "Milch für meinen kleinen Bruder",
    es: "Leche para mi hermanito",
    pt: "Leite para o meu irmãozinho",
    id: "Susu untuk adik kecilku",
  },
  shelter: {
    ar: "مأوى دافئ يحمينا من برد الليل",
    en: "A warm shelter from the cold night",
    tr: "Gecenin soğuğundan koruyan sıcak bir barınak",
    fr: "Un abri chaud contre le froid de la nuit",
    de: "Ein warmes Dach gegen die kalte Nacht",
    es: "Un refugio cálido contra el frío de la noche",
    pt: "Um abrigo quente contra o frio da noite",
    id: "Tempat berteduh hangat dari dinginnya malam",
  },
  education: {
    ar: "حقيبة جديدة، وغدًا إلى المدرسة",
    en: "A new school bag — school tomorrow!",
    tr: "Yeni bir çanta, yarın okula!",
    fr: "Un nouveau cartable, et demain l’école !",
    de: "Ein neuer Schulranzen – morgen in die Schule!",
    es: "Una mochila nueva, ¡mañana al colegio!",
    pt: "Uma mochila nova, amanhã vou à escola!",
    id: "Tas baru, besok ke sekolah!",
  },
  medicine: {
    ar: "زرت الطبيب، واطمأنت أمي",
    en: "I saw the doctor, and Mum is reassured",
    tr: "Doktora gittim, annem rahatladı",
    fr: "J’ai vu le médecin, maman est rassurée",
    de: "Ich war beim Arzt, Mama ist beruhigt",
    es: "Fui al médico y mamá está tranquila",
    pt: "Fui ao médico e a mamãe ficou tranquila",
    id: "Aku sudah ke dokter, ibu jadi tenang",
  },
  psych: {
    ar: "ألعاب نلعب بها أنا وصديقاتي",
    en: "Toys to play with my friends",
    tr: "Arkadaşlarımla oynayacak oyuncaklar",
    fr: "Des jouets pour jouer avec mes amies",
    de: "Spielzeug für mich und meine Freundinnen",
    es: "Juguetes para jugar con mis amigas",
    pt: "Brinquedos para brincar com as minhas amigas",
    id: "Mainan untuk bermain bersama teman-temanku",
  },
};
export const needLine = (key: string, locale: string) => pick(NEED_LINES[key], locale);

/** Where each region's girl stands on the illustrated map (percent of the 1440×760 scene). */
export const MAP_PLACES: Record<string, { x: number; y: number }> = {
  gaza: { x: 84, y: 75 },
  quds: { x: 61, y: 37 },
  syria: { x: 13.5, y: 47 },
  sudan: { x: 23.5, y: 86 },
  yemen: { x: 75.5, y: 93 },
};

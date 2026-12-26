import type { ChavrutaProblem } from '../domain/graph'
import { gematria } from '../domain/hebrew'
import type { Member } from '../data/store'
import type { Seder } from '../domain/types'

/** Every visible string, in one place. */
export const t = {
  appName: 'עץ החברותות', yeshiva: 'ישיבת ברכת משה', town: 'מעלה אדומים',
  tree: 'העץ', people: 'אנשים', connection: 'מה הקשר?', add: 'הוספת חברותא', addShort: 'חברותא', menu: 'תפריט',
  loading: 'טוען…', loadFailed: 'לא הצלחנו לטעון את העץ.', retry: 'לנסות שוב',
  saveFailed: 'השמירה לא הצליחה. שום דבר לא אבד, אפשר לנסות שוב.',
  deleteFailed: 'המחיקה לא הצליחה.',
  conflict: 'מישהו אחר שינה או מחק את זה בזמן שערכת, ולכן השינוי שלך לא נשמר. סוגרים ופותחים שוב כדי לראות את הגרסה החדשה.',

  emptyTitle: 'מי למד עם מי?',
  emptyText: 'מוסיפים חברותא אחת, ומשם העץ גדל: החברותות שלך, החברותות שלהם, וכן הלאה.',
  addFirst: 'הוספת החברותא הראשונה', loadSample: 'לנסות עם נתוני דוגמה',

  year: 'שנה', allYears: 'כל השנים', distance: 'מרחק', everyone: 'כולם', fit: 'הצגת הכול',
  zoomIn: 'הגדלה', zoomOut: 'הקטנה',
  noneThatYear: (y: string) => `לא רשומה חברותא בשנת ${y}.`,
  hidden: (n: number) => (n === 1 ? 'עוד אדם אחד רחוק יותר' : `עוד ${n} אנשים רחוקים יותר`),
  treeOf: (name: string) => `עץ החברותות של ${name}`,

  machzor: 'מחזור', machzorN: (n: number) => `מחזור ${gematria(n)}`, noMachzor: 'רבנים וללא מחזור',
  chavrutot: 'חברותות',
  count: (n: number) => (n === 0 ? 'עדיין אין חברותות' : n === 1 ? 'חברותא אחת' : `${n} חברותות`),
  unknownYears: 'שנים לא ידועות',
  me: 'זה אני', isMe: 'זה אתה', notMe: 'זה לא אני', howConnected: 'איך אנחנו קשורים?', myTree: 'העץ שלי',
  whoAmI: 'מי אתה?', whoAmIText: 'בוחרים את השם שלך, ומעכשיו העץ ייפתח עליך. שואלים את זה פעם אחת בכל מכשיר, ואפשר להחליף בתפריט.',
  switchMe: (name: string) => `אני לא ${name}`,
  myName: 'השם שלי', notNow: 'לא עכשיו', chooseMe: 'צריך לבחור את השם שלך מהרשימה.',
  editPerson: 'עריכת פרטים', edit: 'עריכה', delete: 'מחיקה', close: 'סגירה', cancel: 'ביטול', save: 'שמירה', saving: 'שומר…',
  editMine: 'עריכת הפרטים שלי', suggestEdit: 'הצעת תיקון לפרטים', sendSuggestion: 'שליחה לאישור',
  suggestIntro: (name: string) => `השינוי בפרטים של ${name} יחכה לאישור של מנהל. עד אז העץ נשאר כמו שהוא.`,
  suggested: 'ההצעה נשלחה, ומחכה לאישור של מנהל.', sentInstead: 'הרישום הזה לא מקושר לחשבון שלך, ולכן השינוי נשלח לאישור של מנהל.',
  linkIntro: 'עם השמירה, החשבון שלך יקושר לרישום הזה בעץ, ומעכשיו תוכל לשנות בו פרטים בלי אישור.',
  waitingFor: 'מחכה לאישור:', takeBack: 'ביטול ההצעה',
  suggestions: 'הצעות תיקון', suggestionsN: (n: number) => `הצעות תיקון (${n})`,
  suggestionsIntro: 'שינויים שחברים הציעו בפרטים של אחרים. אישור מעדכן את העץ, ואפשר לבטל אותו בהיסטוריה.',
  noSuggestions: 'אין הצעות שמחכות.', now: 'עכשיו:', proposed: 'ההצעה:', approve: 'אישור', reject: 'דחייה',
  approveFailed: 'האישור לא הצליח. אולי הפרטים השתנו בינתיים. בודקים שוב ומנסים.', dismissFailed: 'זה לא הצליח. אפשר לנסות שוב.',
  linkedTo: (name: string) => `בעץ: ${name}`, unlink: 'ביטול הקישור',
  confirmUnlink: (who: string, name: string) => `לבטל את הקישור בין ${who} לבין ${name}? בפעם הבאה שישמור את הפרטים שלו הוא יבחר מחדש.`,
  fold: 'הסתרת הפרטים', unfold: 'הצגת הפרטים',
  connectedTo: (n: number, me: boolean) => `${me ? 'הקשרים שלי' : 'קשרים'}: ${n === 1 ? 'אדם אחד' : `${n} אנשים`}`,
  through: (n: number) => (n === 0 ? 'ישירות' : n === 1 ? 'דרך אדם אחד' : `דרך ${n} אנשים`),
  distancesNote: 'כל אדם נספר פעם אחת, בדרך הקצרה ביותר, לפי כל מה שרשום בעץ עד עכשיו.',
  cannotDeletePerson: 'כדי למחוק אדם צריך קודם למחוק את החברותות שלו.',
  confirmDeletePerson: (name: string) => `למחוק את ${name} מהעץ?`,
  confirmDeleteChavruta: 'למחוק את החברותא הזאת?',

  search: 'חיפוש לפי שם', searchPeople: 'חיפוש אדם', searchHint: 'בוחרים אדם, והעץ נפתח עליו.', nobodyFound: 'לא נמצא אף אחד בשם הזה.',
  waiting: (n: number) => (n === 1 ? 'יש עוד אדם אחד בלי חברותא רשומה. מוצאים אותו בחיפוש.' : `יש עוד ${n} אנשים בלי חברותא רשומה. מוצאים אותם בחיפוש.`),
  moreMatches: (n: number) => (n === 1 ? 'יש עוד אחד. כדאי להמשיך להקליד.' : `יש עוד ${n}. כדאי להמשיך להקליד.`),

  editChavruta: 'עריכת חברותא', who: 'מי', withWhom: 'עם מי', choosePerson: 'שם פרטי ומשפחה',
  addNew: (name: string) => `להוסיף את ${name} כאדם חדש`, change: 'החלפה', newPerson: 'אדם חדש',
  firstName: 'שם פרטי', lastName: 'שם משפחה', rabbi: 'רב', machzorHint: 'ל״ה או 35', badMachzor: 'צריך לכתוב מחזור באותיות או במספר, למשל ל״ה או 35.',
  sameName: (who: string) => `כבר יש בעץ ${who}. אם זה אותו אדם, עדיף לבחור אותו מהרשימה.`,
  from: 'משנת', to: 'עד שנת', dontRemember: 'לא זוכרים באילו שנים',
  seder: 'סדר', noSeder: 'לא צוין', several: 'אפשר לבחור כמה',
  sederNames: { morning: 'סדר בוקר', lunch: 'הפסקת צהריים', noon: 'סדר צהריים', evening: 'סדר ערב', emuna: 'סדר אמונה' } as Record<Seder, string>,
  level: 'בוגר וצעיר', levels: { equal: 'באותה רמה', byAge: 'לפי המחזור' },
  /** Generations up from the person in the middle, then down. */
  kin: {
    '1-0': 'אבא', '2-0': 'סבא', '3-0': 'סבא רבה', '4-0': 'סבא רבה־רבה',
    '0-1': 'בן', '0-2': 'נכד', '0-3': 'נין', '0-4': 'חימש',
    '1-1': 'אח', '1-2': 'אחיין', '2-1': 'דוד', '2-2': 'בן דוד', '2-3': 'נכדוד',
  } as Record<string, string | undefined>,
  olderChavruta: 'חברותא בוגרת', youngerChavruta: 'חברותא צעירה',
  topic: 'מה למדתם', optional: 'לא חובה',
  needBoth: 'צריך לבחור שני אנשים.', needFirstName: 'צריך שם פרטי.',
  problems: {
    samePerson: 'צריך שני אנשים שונים.',
    halfYears: 'צריך למלא את שתי השנים.',
    yearOrder: 'שנת הסיום מוקדמת משנת ההתחלה.',
    yearRange: 'השנה לא נראית נכונה.',
    overlap: 'החברותא הזאת כבר רשומה לשנים ולסדר האלה.',
  } as Record<ChavrutaProblem, string>,

  unverified: 'לא מאומת', verifyYes: 'כן, למדנו יחד', denyYes: 'לא למדנו יחד', didYou: 'למדתם יחד?',
  confirmDeny: (partner: string, when: string) => `לא למדת עם ${partner}? ${when}. החברותא הזאת תוסר מהעץ.`,
  confirmVerify: (partner: string, when: string) => `למדת עם ${partner}? ${when}`,
  overlapUnverified: 'החברותא הזאת כבר רשומה, אבל עוד לא מאומתת. כל אחד מהשניים יכול לאמת אותה: לוחצים "לאמת" לידה ברשימת החברותות שלו.',

  kinIs: (name: string, kin: string, of: string) => `${name} הוא ${kin} של ${of}`,
  kinIsYours: (name: string, kin: string) => `${name} הוא ${kin} שלך`,
  youAreKin: (kin: string, of: string) => `אתה ${kin} של ${of}`,
  kinOf: ' של ', another: (kin: string) => `${kin} אחר`, kinUnknown: 'חברותא',
  pathTitle: 'מה הקשר ביניהם?', pathIntro: 'בוחרים שני אנשים ורואים את שרשרת החברותות הקצרה ביניהם.',
  first: 'אדם ראשון', second: 'אדם שני',
  direct: 'למדו יחד כחברותא.', steps: (n: number) => `שרשרת של ${n} חברותות מחברת ביניהם.`,
  noPath: 'עדיין אין שרשרת חברותות ביניהם. אולי חסרה בעץ חברותא שמחברת.',

  demo: 'גרסת הדגמה: השמות מומצאים, ושינויים נמחקים ברענון הדף.', demoMenu: 'בהדגמה אין שמירה וגיבוי.',
  onDevice: 'הנתונים שמורים רק במכשיר הזה.',
  export: 'שמירת גיבוי לקובץ', import: 'טעינה מקובץ', importFailed: 'הקובץ הזה אינו קובץ תקין של עץ החברותות.',
  confirmImport: (people: number, pairs: number) =>
    `לטעון גיבוי של ${people} אנשים ו־${pairs} חברותות? מה שנמצא גם בעץ וגם בקובץ יוחלף במה שכתוב בקובץ, גם אם תוקן מאז, ומה שנמחק יחזור.`,
  importYes: 'לטעון ולהחליף',
  confirmAdd: (people: number, pairs: number, already: number) =>
    pairs === 0 ? `להוסיף ${people} אנשים לרשימה שבוחרים ממנה? הם יופיעו בעץ רק כשתירשם להם חברותא.` :
    `להוסיף לעץ ${people} אנשים ו־${pairs} חברותות? שום דבר שכבר נמצא בעץ לא ישתנה.${already ? ` ${already} חברותות מהקובץ כבר נמצאות בעץ.` : ''}`,
  addYes: 'להוסיף', nothingNew: 'כל מה שבקובץ כבר נמצא בעץ.',
  added: (people: number, pairs: number) => (pairs === 0 ? `נוספו ${people} אנשים לרשימה.` : `נוספו ${people} אנשים ו־${pairs} חברותות.`),

  history: 'היסטוריית שינויים', historyIntro: 'רק מנהלים רואים את הדף הזה. ביטול של שינוי מחזיר את מה שהיה לפניו.',
  noHistory: 'עדיין אין שינויים.', historyFailed: 'לא הצלחנו לטעון את ההיסטוריה.', older: 'שינויים ישנים יותר',
  actions: { added: 'נוסף:', changed: 'שונה:', deleted: 'נמחק:' }, wasBefore: 'לפני כן:',
  pairOf: (a: string, b: string) => `${a} עם ${b}`, someoneDeleted: 'אדם שנמחק', unknownMember: 'לא ידוע', asEquals: 'באותה רמה',
  together: (n: number) => `${n} שינויים בבת אחת:`, peopleN: (n: number) => (n === 1 ? 'אדם אחד' : `${n} אנשים`), chavrutotN: (n: number) => (n === 1 ? 'חברותא אחת' : `${n} חברותות`),
  undo: 'ביטול השינוי', undoFrom: 'ביטול כל מה שאותו אדם עשה מכאן והלאה', undoBatch: 'ביטול כולם, וכל מה שאותו אדם עשה אחריהם',
  undoFailed: 'הביטול לא הצליח. אולי זה שונה שוב מאז, ואז מבטלים קודם את השינוי המאוחר יותר.',
  confirmUndoFrom: (who: string) => `לבטל את השינוי הזה ואת כל מה ש־${who} עשה אחריו? תיקונים מאוחרים של אחרים יישארו.`, undoFromYes: 'לבטל הכול',
  undoneCount: (undone: number, skipped: number) =>
    `${undone === 1 ? 'בוטל שינוי אחד' : `בוטלו ${undone} שינויים`}${skipped === 0 ? '' : skipped === 1 ? ', ושינוי אחד נשאר כי שונה מאז או שהוא בשימוש' : `, ו־${skipped} נשארו כי שונו מאז או שהם בשימוש`}.`,

  members: 'חברים והרשאות', membersFailed: 'לא הצלחנו לטעון את רשימת החברים.',
  membersIntro: 'חבר רואה את כל העץ, מוסיף חברותות, עורך את הפרטים שלו ומציע תיקונים לפרטים של אחרים. מנהל יכול גם לאשר הצעות, למחוק הכול, לבטל שינויים, לאחד כפילויות ולנהל את הדף הזה.',
  roles: { member: 'חבר', admin: 'מנהל', blocked: 'חסום' } as Record<Member['role'], string>,
  you: 'אתה', joined: (date: string) => `בעץ מאז ${date}`, roleOf: (who: string) => `ההרשאה של ${who}`, searchMembers: 'חיפוש לפי שם או אימייל',
  confirmRole: {
    member: (who) => `לתת ל־${who} הרשאה של חבר רגיל?`,
    admin: (who) => `להפוך את ${who} למנהל? הוא יוכל לעשות כל מה שאתה יכול, כולל לשנות את ההרשאה שלך.`,
    blocked: (who) => `לחסום את ${who}? לא תהיה לו גישה לעץ, גם לא דרך קישור ההזמנה. מה שהוא הוסיף יישאר.`,
  } as Record<Member['role'], (who: string) => string>,
  roleYes: { member: 'להפוך לחבר', admin: 'להפוך למנהל', blocked: 'לחסום' } as Record<Member['role'], string>,
  roleFailed: 'ההרשאה לא השתנתה. אפשר לנסות שוב.',
  inviteIntro: 'מי שפותח את הקישור נכנס עם Google ומצטרף. שולחים אותו רק לאנשי הישיבה.',
  copy: 'העתקת הקישור', copied: 'הועתק', copyFailed: 'ההעתקה לא הצליחה. אפשר לסמן את הקישור ולהעתיק אותו ידנית.',
  newLink: 'קישור חדש', confirmNewLink: 'ליצור קישור חדש? הקישור הקודם יפסיק לעבוד. מי שכבר הצטרף נשאר.', linkFailed: 'הקישור לא הוחלף. אפשר לנסות שוב.',
  blocked: (email: string) => `לחשבון ${email} אין גישה לעץ. אם זו טעות, פנו למנהל העץ.`,

  mergeOpen: 'איחוד עם רישום כפול', mergeTitle: (name: string) => `איחוד רישום כפול של ${name}`, mergeWho: 'הרישום המיותר', merge: 'איחוד',
  mergeExplain: (keep: string, extra: string | null) => `כל החברותות של ${extra ?? 'הרישום המיותר'} יעברו אל ${keep}, והרישום המיותר יימחק.`,
  mergeChoose: 'צריך לבחור את הרישום המיותר.', mergeTogether: 'השניים רשומים כחברותא זה של זה, אז אלה שני אנשים שונים.', mergeFailed: 'האיחוד לא הצליח. שום דבר לא השתנה.',

  clear: 'מחיקת כל הנתונים מהמכשיר', confirmClear: 'למחוק את כל האנשים והחברותות מהמכשיר הזה? אי אפשר לבטל.',
  privacy: 'מדיניות פרטיות',
  signIn: 'כניסה עם Google', signOut: 'יציאה', signInText: 'העץ פתוח רק לאנשי הישיבה.', signInFailed: 'הכניסה לא הצליחה.',
  codeTitle: 'קישור ההזמנה', codeText: 'כדי להצטרף פותחים את קישור ההזמנה של הישיבה, או מדביקים אותו כאן. צריך את זה רק פעם אחת.', join: 'הצטרפות', wrongCode: 'קישור ההזמנה לא תקין, או שהוחלף בחדש.',
  joinFailed: 'לא הצלחנו לבדוק את הקישור. אחרי עשרה ניסיונות צריך לחכות שעה.',
}

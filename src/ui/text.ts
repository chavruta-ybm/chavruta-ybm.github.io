import type { ChavrutaProblem } from '../domain/graph'
import { gematria } from '../domain/hebrew'
import type { Seder } from '../domain/types'

/** Every visible string, in one place. */
export const t = {
  appName: 'עץ החברותות', yeshiva: 'ישיבת ברכת משה', town: 'מעלה אדומים',
  tree: 'העץ', people: 'אנשים', connection: 'מה הקשר?', add: 'הוספת חברותא', menu: 'תפריט',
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
  editPerson: 'עריכת פרטים', edit: 'עריכה', delete: 'מחיקה', close: 'סגירה', cancel: 'ביטול', save: 'שמירה', saving: 'שומר…',
  cannotDeletePerson: 'כדי למחוק אדם צריך קודם למחוק את החברותות שלו.',
  confirmDeletePerson: (name: string) => `למחוק את ${name} מהעץ?`,
  confirmDeleteChavruta: 'למחוק את החברותא הזאת?',

  search: 'חיפוש לפי שם', nobodyFound: 'לא נמצא אף אחד בשם הזה.',

  editChavruta: 'עריכת חברותא', who: 'מי', withWhom: 'עם מי', choosePerson: 'שם פרטי ומשפחה',
  addNew: (name: string) => `להוסיף את ${name} כאדם חדש`, change: 'החלפה', newPerson: 'אדם חדש',
  firstName: 'שם פרטי', lastName: 'שם משפחה', rabbi: 'רב', machzorHint: 'מספר, אפשר להשאיר ריק',
  sameName: (who: string) => `כבר יש בעץ ${who}. אם זה אותו אדם, עדיף לבחור אותו מהרשימה.`,
  from: 'משנת', to: 'עד שנת', dontRemember: 'לא זוכרים באילו שנים',
  seder: 'סדר', noSeder: 'לא צוין',
  sederNames: { morning: 'סדר בוקר', noon: 'סדר צהריים', evening: 'סדר ערב', emuna: 'סדר אמונה' } as Record<Seder, string>,
  sameShiur: 'בני אותו שיעור, בלי לכתוב בוגרת או צעירה',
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

  pathTitle: 'מה הקשר ביניהם?', pathIntro: 'בוחרים שני אנשים ורואים את שרשרת החברותות הקצרה ביניהם.',
  first: 'אדם ראשון', second: 'אדם שני',
  direct: 'למדו יחד כחברותא.', steps: (n: number) => `שרשרת של ${n} חברותות מחברת ביניהם.`,
  noPath: 'עדיין אין שרשרת חברותות ביניהם. אולי חסרה בעץ חברותא שמחברת.',

  demo: 'גרסת הדגמה: השמות מומצאים, ושינויים נמחקים ברענון הדף.', demoMenu: 'בהדגמה אין שמירה וגיבוי.',
  onDevice: 'הנתונים שמורים רק במכשיר הזה.',
  export: 'שמירת גיבוי לקובץ', import: 'טעינת גיבוי מקובץ', importFailed: 'הקובץ הזה אינו גיבוי תקין של עץ החברותות.',
  confirmImport: (people: number, pairs: number) =>
    `לטעון גיבוי של ${people} אנשים ו־${pairs} חברותות? מה שנמצא גם בעץ וגם בקובץ יוחלף במה שכתוב בקובץ, גם אם תוקן מאז, ומה שנמחק יחזור.`,
  importYes: 'לטעון ולהחליף',

  history: 'היסטוריית שינויים', historyIntro: 'רק מנהלים רואים את הדף הזה. ביטול של שינוי מחזיר את מה שהיה לפניו.',
  noHistory: 'עדיין אין שינויים.', historyFailed: 'לא הצלחנו לטעון את ההיסטוריה.', older: 'שינויים ישנים יותר',
  actions: { added: 'נוסף:', changed: 'שונה:', deleted: 'נמחק:' }, wasBefore: 'לפני כן:',
  pairOf: (a: string, b: string) => `${a} עם ${b}`, someoneDeleted: 'אדם שנמחק', unknownMember: 'לא ידוע', sameShiurShort: 'בני אותו שיעור',
  undo: 'ביטול השינוי', undoFrom: 'ביטול כל מה שאותו אדם עשה מכאן והלאה',
  undoFailed: 'הביטול לא הצליח. אולי זה שונה שוב מאז, ואז מבטלים קודם את השינוי המאוחר יותר.',
  confirmUndoFrom: (who: string) => `לבטל את השינוי הזה ואת כל מה ש־${who} עשה אחריו? תיקונים מאוחרים של אחרים יישארו.`, undoFromYes: 'לבטל הכול',
  undoneCount: (undone: number, skipped: number) =>
    `${undone === 1 ? 'בוטל שינוי אחד' : `בוטלו ${undone} שינויים`}${skipped === 0 ? '' : skipped === 1 ? ', ושינוי אחד נשאר כי שונה מאז או שהוא בשימוש' : `, ו־${skipped} נשארו כי שונו מאז או שהם בשימוש`}.`,

  mergeOpen: 'איחוד עם רישום כפול', mergeTitle: (name: string) => `איחוד רישום כפול של ${name}`, mergeWho: 'הרישום המיותר', merge: 'איחוד',
  mergeExplain: (keep: string, extra: string | null) => `כל החברותות של ${extra ?? 'הרישום המיותר'} יעברו אל ${keep}, והרישום המיותר יימחק.`,
  mergeChoose: 'צריך לבחור את הרישום המיותר.', mergeTogether: 'השניים רשומים כחברותא זה של זה, אז אלה שני אנשים שונים.', mergeFailed: 'האיחוד לא הצליח. שום דבר לא השתנה.',

  clear: 'מחיקת כל הנתונים מהמכשיר', confirmClear: 'למחוק את כל האנשים והחברותות מהמכשיר הזה? אי אפשר לבטל.',
  privacy: 'מדיניות פרטיות',
  signIn: 'כניסה עם Google', signOut: 'יציאה', signInText: 'העץ פתוח רק לאנשי הישיבה.', signInFailed: 'הכניסה לא הצליחה.',
  codeTitle: 'קישור ההזמנה', codeText: 'כדי להצטרף פותחים את קישור ההזמנה של הישיבה, או מדביקים אותו כאן. צריך את זה רק פעם אחת.', join: 'הצטרפות', wrongCode: 'קישור ההזמנה לא תקין, או שהוחלף בחדש.',
  joinFailed: 'לא הצלחנו לבדוק את הקישור. אחרי עשרה ניסיונות צריך לחכות שעה.',
}

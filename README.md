# אתר ההרשמה לאירועי בונים

הסטודנטים נרשמים ונותנים משוב, הצוות מנהל אירועים, והכול נשמר בגיליון Google של הקהילה. העלות 0 ₪.

| קובץ | מה הוא עושה |
|---|---|
| `index.html` | האירועים הפתוחים להרשמה |
| `event.html` | פרטי אירוע והרשמה |
| `feedback.html` | משוב אנונימי |
| `admin.html` | מסך הצוות |
| `privacy.html` | מדיניות פרטיות. נדרשת גם בשביל הכניסה עם Google |
| `js/config.js` | שני הערכים שממלאים: כתובת השרת ו Client ID |
| `js/questions.js` | סוגי השאלות |
| `apps-script/Code.gs` | השרת. מעתיקים אותו ידנית ל Apps Script |

## הקמה, 11 שלבים

את שלבים 1 עד 6 עושים כשמחוברים לחשבון bonim.community.bgu@gmail.com.

1. פותחים גיליון חדש ב Google Sheets, ומשם Extensions ← Apps Script.
2. מוחקים את מה שיש בעורך, מדביקים את כל `apps-script/Code.gs` ושומרים.
3. בוחרים למעלה את הפונקציה `setup`, לוחצים Run ומאשרים הרשאות. נוצרות הלשוניות "אירועים" ו"צוות".
4. בלשונית "צוות" מוסיפים שורה לכל איש צוות: מייל Google ושם. רק מי שמופיע שם נכנס למסך הצוות.
5. מריצים באותה דרך את `installTriggers`. מעכשיו התזכורות נבדקות פעם בשעה.
6. יוצרים Client ID ב https://console.cloud.google.com : פרויקט חדש, APIs & Services ← Credentials ← Create credentials ← OAuth client ID ← Web application. ב Authorized JavaScript origins מוסיפים `https://bonim-bgu.github.io` בלי לוכסן בסוף. ב Branding ממלאים את כתובת האתר ואת `privacy.html`, ואז ב Audience לוחצים Publish app, אחרת רק משתמשי בדיקה יוכלו להיכנס.
7. מדביקים את ה Client ID בשני מקומות: `CLIENT_ID` בראש `Code.gs`, ו `CLIENT_ID` בקובץ `js/config.js`.
8. ב Apps Script: Deploy ← New deployment ← Web app. Execute as: Me. Who has access: Anyone. את הכתובת שמסתיימת ב `/exec` מדביקים ב `API_URL` בקובץ `js/config.js`.
9. מעלים את כל הקבצים לריפו `bonim-events` בארגון bonim-bgu.
10. בריפו: Settings ← Pages ← Deploy from a branch ← main ← Save. אחרי כדקה האתר באוויר: https://bonim-bgu.github.io/bonim-events/
11. בדיקה: יוצרים אירוע ניסיון, נרשמים, מנסים להירשם שוב עם אותו מספר, קובעים תזכורת קרובה, מסמנים הגעה, פותחים משוב וממלאים אותו.

## חשוב לדעת

* **שינוי ב Code.gs:** אחרי שמירה צריך Deploy ← Manage deployments ← Edit ← New version. לא פותחים פריסה חדשה, כי הכתובת תשתנה.
* **המאגר ציבורי:** לא מכניסים אליו נתונים, סיסמאות או רשימות נרשמים. כתובת השרת וה Client ID אינם סודיים.
* **מיילים:** בחשבון Gmail רגיל אפשר לשלוח לכ 100 נמענים ביום, כולל מיילי האישור. אם המכסה נגמרת, שאר התזכורות יוצאות בהרצות הבאות, כל עוד האירוע לא התחיל. באירוע גדול קובעים תזכורת יומיים מראש.
* **בגיליון:** מותר לשנות סדר עמודות וטקסט של כותרת. לא מוחקים את ההערות שעל הכותרות, כי לפיהן השרת מזהה עמודה. לא מוחקים לשוניות של אירוע פעיל.
* **מחיקת אירוע:** מוחקים את השורה שלו בלשונית "אירועים" ואת שתי הלשוניות שלו.

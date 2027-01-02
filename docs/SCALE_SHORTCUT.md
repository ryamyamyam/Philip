# Scale readings from Apple Health (0.42.6, D-069)

The Omron scale sends its readings to the OMRON connect app, which can write weight and body fat into
Apple Health. Philip is a web app and can't read Apple Health, so an iPhone Shortcut does it: every time
you leave OMRON connect, it sends the newest reading to your Worker, and Philip saves it the next time you
open it. Only weight and body fat % come through; muscle %, visceral level, BMR and body age have no
Apple Health type and stay in OMRON connect.

Before you start: the Worker has the scale inbox (`cd push-worker && npm run deploy` once after 0.42.6),
and Philip is paired with Philip in the cloud (Settings › Philip's brain).

## 1. OMRON connect → Apple Health
1. In OMRON connect, open the settings and find the linked apps (連携アプリ / Connected apps). Turn on
   **Apple Health** and allow it to write **Weight** and **Body Fat Percentage**.
2. Weigh in and let the reading transfer. In the Health app, Browse › Body Measurements › Weight should
   show it.

## 2. Copy what the Shortcut needs from Philip
Settings › Your data › **Scale from Apple Health** has **Copy address** and **Copy token for the
Shortcut**. You'll paste both in step 3.5, one at a time.

## 3. Build the Shortcut
In Shortcuts, tap **+**, name it **Philip scale**, then add these actions in order.

1. **Find Health Samples**: Type is **Weight**. Sort by **Start Date**, Order **Latest First**, Limit on, **1**.
2. **Find Health Samples** again: Type is **Body Fat Percentage**, same sort, Limit **1**.
3. **Format Date**: tap Date, pick the first *Health Samples* and choose **Start Date**. Date Format
   **ISO 8601**, **Include ISO 8601 Time** on.
4. **Format Date** again, for the second *Health Samples*' **Start Date**, same format.
5. **Get Contents of URL**:
   - URL: paste the **address** from Philip (it ends in `/scale`).
   - Show More › Method **POST**.
   - Headers › Add new header: Key `Authorization`, Value `Bearer ` (with a space) and then paste the **token**.
   - Request Body **JSON**, with four **Text** fields:
     - `date` = the first *Formatted Date*
     - `weight` = the first *Health Samples*
     - `bodyFat` = the second *Health Samples*
     - `bodyFatDate` = the second *Formatted Date*
6. Tap ▶ to run it once. Allow it to read Weight and Body Fat Percentage when asked. It should show
   `{"ok":true,...}` with your numbers.

## 4. Run it by itself
Shortcuts › **Automation** › **+** › **App**. Choose **OMRON connect**, tick **Is Closed** (untick Is
Opened), pick **Run Immediately** and turn off **Notify When Run**. Next › **Philip scale**.

## Every day
Weigh in, open OMRON connect until the reading is in, then leave it. Open Philip: a line says the reading
was saved, and it's that day's weigh-in with body fat marked as from the scale. If you typed a weigh-in
for the same day after you stood on the scale, yours stays.

If nothing arrives: Settings › Your data › Scale from Apple Health › **Check for readings now** says why.

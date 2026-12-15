# Weight trend smoothing and sensible goal pacing

Research for issue #92 (child of map issue #85). Researched 2026-12-15.

Method: primary sources only (the publisher of each claim). Where a primary source is silent, the text says so and marks any recommendation as our own inference.

## Summary

- Smooth daily weights with an exponentially weighted moving average (EWMA): `trend[d] = trend[d-1] + 0.1 * (weight[d] - trend[d-1])`. The 0.1 factor ("10% smoothing") is the one used by The Hacker's Diet, the best-documented consumer weight-trend method.
- Missing days: the primary source says to record a non-number for the day and keep going, so the trend is simply not updated that day. It gives no interpolation rule. Anything beyond that is our design choice (see below).
- Safe pace: CDC and NHS both say about 1 to 2 lb (0.5 to 1 kg) a week. Neither calls it a hard "safe" cap. CDC frames it as the gradual pace that is more likely to be kept off. NHS says "aim to lose 1 to 2lbs, or 0.5 to 1kg, a week" and "do not lose weight suddenly with diets".
- BMI floor: CDC, WHO and NICE all use 18.5 as the lower bound of healthy weight. CDC says BMI should be "considered with other factors" and to talk to a health care provider.

## 1. Trend smoothing

### Method: exponentially smoothed moving average (The Hacker's Diet)

Source: John Walker, *The Hacker's Diet* (Fourmilab, author's own publication).

- Recursive form, given on the book's page: `A[d] = A[d - 1] + P (M[d] - A[d - 1])`, where M is the measurement and A the average. Weighted form: `A_d = sum(S^(i-1) * M_(d-i+1)) / sum(S^(i-1))`. https://fourmilab.ch/hackdiet/www/subsubsection1_4_1_0_8_3.html
- "10% smoothing" means P = 0.1 and hence S = 0.9 (S = 1 - P). The Hacker's Diet text uses a 0.9 smoothing constant for its example charts, with no stated rationale. https://fourmilab.ch/hackdiet/www/subsection1_2_4_0_5.html
- Pencil-and-paper form: add 0.1 times (today's weight minus yesterday's trend) to yesterday's trend. https://fourmilab.ch/hackdiet/e4/pencilpaper.html (seen via search snippet only; page not fetched directly)
- The book assumes one measurement a day ("any other regular interval is equivalent"). https://www.fourmilab.ch/hackdiet/www/subsection1_4_1_0_8.html
- Stated limitation: the average lags the true trend because it only looks backward. Most recent weigh-in has the greatest weight. (Wording seen via search snippet of the Fourmilab text; the page itself was not re-fetched to confirm exact quote.)

Typical factor: P = 0.1 (alpha = 0.1). Larger alpha tracks faster and is noisier; smaller alpha is smoother and lags more. A rough half-life for alpha = 0.1 is ln(0.5)/ln(0.9), about 6.6 days (our arithmetic, not from the source).

### Initialisation

Not stated on the pages fetched (one example chart only notes it assumes a couple of weeks of prior data). Our inference: set trend[0] = first weigh-in.

### Missing days

- Primary source: if you cannot weigh in, note it in the weight column instead of leaving it blank, "Don't leave the Weight cell blank; Excel needs a non-number there to account for the missing weight." No interpolation is described. https://fourmilab.ch/hackdiet/e4/weightmonitor.html
- Across month and year boundaries the trend is carried forward unchanged from the last value. Same page.
- Our inference (not in the source): skipping a missed day equals updating once per recorded reading. If you want gap-aware behaviour, use a time-aware alpha: `alpha_gap = 1 - (1 - 0.1)^gapDays`, which gives the same result as updating daily with the trend held flat. Do not invent weights to fill gaps.

## 2. Safe weekly loss rate

| Body | Statement | Source |
| --- | --- | --- |
| CDC | "People who lose weight at a gradual, steady pace—about 1 to 2 pounds a week—are more likely to keep the weight off." Warns that "Setting unrealistic goals, such as losing 20 pounds in 2 weeks, can leave you feeling defeated and frustrated." Advises talking to a provider with concerns. | https://www.cdc.gov/healthy-weight-growth/losing-weight/index.html |
| NHS | "try to lose weight steadily – aim to lose 1 to 2lbs, or 0.5 to 1kg, a week" and "do not lose weight suddenly with diets". | https://www.nhs.uk/conditions/obesity/ and https://www.nhs.uk/live-well/healthy-weight/managing-your-weight/12-tips-to-help-you-lose-weight/ |
| NHS (very low calorie diets) | "Very low calorie diets are not suitable or safe for everyone. They are usually only recommended if your weight is affecting other health conditions and you need to lose weight quickly." | https://www.nhs.uk/conditions/obesity/ |
| NIDDK (NIH) | No numeric weekly rate, but says "losing weight quickly also increases your risk" (gallstones). Gives size targets: at least 5 to 7% of starting weight to prevent or delay type 2 diabetes; at least 3 to 5% to reduce liver fat. | https://www.niddk.nih.gov/health-information/weight-management/adult-overweight-obesity/health-risks |

Gaps: WHO's obesity fact sheet (https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight) gave no weekly rate in what was fetched. NICE's public guidance page on weight-loss targets (cg189 ifp) returned HTTP 403 and was not read directly; a search summary attributed 0.5 to 1 kg a week to it, which is unverified here. NICE NG246 (Dec 2024) supersedes parts of CG189 and was not read.

Both the CDC and NHS figures are guidance on a sustainable pace, not a legal or clinical maximum. Neither says a faster loss is dangerous for everyone.

## 3. BMI limits an app should respect

- CDC adult categories: underweight below 18.5; healthy 18.5 to less than 25; overweight 25 to less than 30; obesity 30 or more. CDC: "BMI is one potential health indicator" and "should be considered with other factors when assessing an individual's health"; for questions, "talk with your health care provider". https://www.cdc.gov/bmi/adult-calculator/bmi-categories.html
- WHO (Nutrition Landscape Information System): underweight below 18.5; normal weight 18.5 to 24.9; thinness (moderate and severe) below 17.0. https://apps.who.int/nutrition/landscape/help.aspx?helpid=392
- WHO obesity fact sheet: overweight is BMI of 25 or more; obesity is BMI of 30 or more (adults). Children and adolescents (5 to 19) use BMI-for-age, so adult BMI cutoffs do not apply. https://www.who.int/news-room/fact-sheets/detail/obesity-and-overweight
- NHS BMI calculator page says to use the right calculator for adults (18 and over) versus children and teenagers (2 to 17); it gave no ranges on the page fetched. https://www.nhs.uk/live-well/healthy-weight/bmi-calculator/
- NICE CG189 (via search summary, not read directly): healthy weight 18.5 to 24.9; some groups use thresholds lowered by 2.5 kg/m2 for obesity classes; waist-to-height ratio is recommended alongside BMI. https://www.nice.org.uk/guidance/cg189/chapter/1-
- Population variation: WHO's own Asian-population criteria are noted in secondary sources only (not verified against a WHO primary page here).

## 4. Implications for the app (inferences, not source statements)

- Default goal pace: cap at 1 lb (0.5 kg) to 2 lb (1 kg) a week; default to the lower end for small users. Show a gentle warning above 2 lb/kg-equivalent rather than a hard block.
- Floor: do not let a target weight imply a BMI below 18.5. This needs height, which the app must collect. Do not apply adult cutoffs to under-18s.
- Treat the trend, not the daily reading, as the figure for pace. Compute weekly rate from the smoothed trend (for example, trend now minus trend 7 days ago).
- Show BMI as informational only, with CDC's caveat that BMI is one indicator, and a pointer to a health care provider.
- Not medical advice; none of these sources is a diagnosis. Anyone pursuing very fast loss, or with underweight BMI, should be pointed to a clinician.

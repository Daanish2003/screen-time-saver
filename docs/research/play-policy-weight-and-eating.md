# Play policy and safe messaging for weight and eating features

Research for GitHub issue #91 (child of #85). Researched 2026-12-15.

**Question.** What do Google Play's health policies and widely accepted eating-disorder safe-messaging guidance require or forbid for Stillquest (Android, local-first, no server) with weight and waist check-ins, a trend, and eating-related Habit templates, with no calorie counting?

**Method note.** Play policy pages were read through a page-to-markdown fetcher that paraphrases and cannot show full verbatim text. Short quotes below are as returned by the fetcher. Before launch, re-read the live policy pages in Play Console. Play pages carry no visible effective date.

## 1. Google Play requirements (primary sources)

### 1.1 Health Content and Services policy
Source: https://support.google.com/googleplay/android-developer/answer/16679511

- Forbidden: health and medical functionality that is "misleading or potentially harmful".
- Apps that are not regulated medical devices must include, in the store description, a disclaimer that the app is "not a medical device and does not diagnose, treat, cure, or prevent any medical condition".
- Apps must also remind users to consult a healthcare professional for medical advice, diagnosis or treatment. The page does not say whether this reminder must sit in the store listing, in the app or both. The safe reading is to do both.
- Health misinformation: no health claims that contradict medical consensus or could harm users.
- Unapproved substances: no hCG or ephedra for weight loss or control. This is irrelevant to Stillquest beyond showing that Play treats weight-control claims as a risk area.
- The policy has no dedicated rule on eating disorders, weight tracking, goal weights or pace. Eating-disorder safety is therefore not a Play-mandated item. It falls under "potentially harmful" and the design guidance in section 2.

### 1.2 Health apps declaration (Play Console)
Source: https://support.google.com/googleplay/android-developer/answer/14738291

- Every app must complete it. Apps with no health features must still certify that.
- It has a "Nutrition and Weight Management" category (under Health and fitness). Stillquest's weight check-ins and eating Habits fit it. Declare it. A mental-health category may apply if Habits are framed that way; decide at submission.
- Google reviews the declaration as part of app review, and it must be accurate.
- The page sets out no privacy-policy rule. The privacy-policy requirement for health apps is stated in the policy summary (see 1.1 fetch) and in the Data safety page below.

### 1.3 Data safety section
Source: https://support.google.com/googleplay/android-developer/answer/10787469

- "Collect" means sending user data off the device. Data that stays on the device and is only processed locally does not need to be disclosed.
- The form must still be completed, and a privacy policy linked, even if no data is collected.
- Weight and waist values would be "Health info" if collected. For Stillquest they are not collected, as long as nothing leaves the device. This needs a check of every SDK, crash reporter, analytics tool, backup export and share-sheet feature. Third-party SDK collection counts toward the declaration.
- Declarations must stay accurate. Inaccurate ones can lead to enforcement.
- Open question: whether Android Auto Backup of the local database counts as "collection" is not settled by this page. Verify.

### 1.4 Metadata policy (store listing)
Source: https://support.google.com/googleplay/android-developer/answer/9898842

- Title, icon, description and screenshots must be "honest, relevant, and suitable for all audiences".
- Title 30 characters or fewer. No emoji or repeated special characters. No ranking, price or award claims ("#1", "Popular").
- No unattributed or anonymous user testimonials in the description.
- No keyword spam. Screenshots must reflect the real app.
- The page does not address health claims directly. Those fall under 1.1.

### 1.5 Enforcement
Source: https://support.google.com/googleplay/android-developer/answer/9899234 (Enforcement Process)

Metadata such as title and description is among the things reviewed. Consequences range from rejection to removal and account termination.

## 2. Safe-messaging and design guidance

Caveat: the safe-messaging bodies below write for journalists and media, not app makers. Applying them to an app is an inference. The one app-specific primary source found is the Eikey study.

### 2.1 Guidance texts
- NEDA, Tips for Responsible Media Coverage: https://www.nationaleatingdisorders.org/tips-responsible-media-coverage/
  - "Avoiding numbers, stereotypes, and before/after comparisons is critical."
  - Do not give current or past weight, or calorie and quantity figures.
  - Do not glamorize restriction or present it as "astounding will-power" or "incredible self-control".
  - Do not treat weight loss as the measure of recovery.
  - Do not stereotype higher-weight people. Use neutral terms such as "higher weight people", not "obese".
  - Encourage help-seeking. NEDA lists crisis text support (text "HOME" to 741741, US).
- Beat (UK), Media guidelines: https://www.beateatingdisorders.org.uk/media-centre/media-guidelines/
  - "We discourage mentions of specific weights or the lowest weight a person reached."
  - Avoid detail of behaviours and harmful images. The full PDF was not readable here.
- NEDC / Mindframe (Australia): https://nedc.com.au/eating-disorders/prevention/media-guidelines/
  - Avoid "detail of specific behaviours or measurements". Portray eating disorders as serious mental illnesses.

### 2.2 App-specific evidence
- Eikey, "Effects of diet and fitness apps on eating disorder behaviours: qualitative study", BJPsych Open 2021;7(5):e176. https://pmc.ncbi.nlm.nih.gov/articles/PMC8485346
  - 24 participants, small and qualitative, so it shows perceived effects only.
  - Fixation on numbers, rigid rules, dependency and shame were reported. Red/green feedback on staying within a target was a key trigger.
  - Warning messages about low weight sometimes motivated restriction instead of deterring it.
  - Harms appeared in both weight-loss-focused and recovery-focused users.
  - Implication: a disclaimer or warning alone does not make a numeric-goal feature safe. Design choices matter more than copy.
- NHS, Eating disorders overview: https://www.nhs.uk/mental-health/feelings-symptoms-behaviours/behaviours/eating-disorders/overview/
  - Lists worrying about weight and body shape and checking or tracking weight among related signs, and "See a GP as soon as you can". It also gives the Beat helpline 0808 801 0677 (UK).
  - Use this for in-app signposting copy. Pick region-appropriate resources.

### 2.3 What was not found
- No primary source setting a "safe" weekly weight-loss rate was retrieved. The NHS pages tried returned 404. Any pace cap in the app is a design decision to be cited from a clinical source (for example NHS or NICE) before shipping. Do not state a number in copy from memory.
- No Play rule on BMI, goal weight or pace.
- No official AED media guide or NEDA position on tracking apps was retrieved.

## 3. Constraints for Stillquest

Items marked (Play) trace to a Play requirement. Items marked (design) are recommendations drawn from section 2, not store rules.

### Store listing
1. (Play) Include the disclaimer: "not a medical device and does not diagnose, treat, cure, or prevent any medical condition", plus a prompt to consult a healthcare professional.
2. (Play) Do not claim weight loss, health outcomes or medical benefit. Position as a self-tracking and habit tool.
3. (Play) No testimonials, rankings or before/after screenshots. Screenshots must show the real app.
4. (design) Avoid "weight loss", "diet", "lose X kg" language in title, short and full description. Lead with habits and reflection.
5. (design) Do not show specific body weights in screenshots, or show clearly placeholder values.
6. (Play) Declare "Nutrition and Weight Management" in the Health apps declaration. Link a privacy policy. State no data collected, if true.

### In-app copy
7. (Play) Repeat the not-medical-advice line and a see-a-professional reminder in-app, for example in settings or about and at first weight entry.
8. (design) No praise or shaming tied to weight change. No red/green, "good/bad", streak-of-loss or "you lost X" messaging. Use neutral wording for the trend.
9. (design) No framing of restriction or skipped meals as discipline. Eating Habit templates should be about regularity, variety and mindfulness. They must not set food quantities, fasting windows or restriction. Avoid calorie, portion-size and macro numbers.
10. (design) Neutral, non-stigmatizing weight vocabulary.
11. (design) Provide a help signpost (for example in settings or a "need support" link) with region-appropriate resources such as a GP, Beat (UK) or NEDA (US). Do not rely on it as the only safeguard (Eikey).

### Goals and pace
12. (design) Make weight and waist tracking opt-in and skippable. Allow hiding the numbers and showing trend only. Allow switching tracking off without losing Habits.
13. (design) Do not promote a target weight or rate. If a target is allowed, cap pace and block targets implying low weight. The cap value needs a clinical citation, which was not found. Consider no target weight at all.
14. (design) Limit logging pressure. No reminders to weigh frequently and no streaks on weighing. NHS lists checking and tracking weight as a related sign.
15. (design) Consider an adults-only (18+) stance in the listing and the content rating questionnaire. Neither Play nor the guidance read here mandates it. The age gate is a product decision.

### Privacy
16. (Play) Keep weight and waist data on-device. Audit SDKs, logs, crash reports, backups and exports so the Data safety answer "no data collected" stays true.

## 4. Open questions
- Exact current wording of the Play disclaimer rule. Re-read in Play Console.
- Whether Auto Backup counts as collection for Data safety.
- A cited clinical source for a pace cap, if any pace or target feature is kept.
- Content rating questionnaire answers for health and weight content.

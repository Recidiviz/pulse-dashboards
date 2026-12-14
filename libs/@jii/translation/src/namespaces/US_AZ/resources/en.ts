// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2025 Recidiviz, Inc.
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program.  If not, see <https://www.gnu.org/licenses/>.
// =============================================================================

import aboutInfoPage from "./aboutInfoPage.md?raw";
import aboutInfoPageWithClassification from "./aboutInfoPageWithClassification.md?raw";
import dprInfoPage from "./dprInfoPage.md?raw";
import initialClassIntro from "./initialClassIntro.md?raw";
import ionInfoPage from "./ionInfoPage.md?raw";
import lowerPoints from "./lowerPoints.md?raw";
import noClassIntro from "./noClassIntro.md?raw";
import raisePoints from "./raisePoints.md?raw";
import reclassIntro from "./reclassIntro.md?raw";

export default {
  about: {
    heading: "About the App",
    body: aboutInfoPage,
    bodyWithClassification: aboutInfoPageWithClassification,
  },
  homePageLinkText: "Home Page",
  backToHomePageLinkText: "Back to Home",
  moreInfoPageLinksHeading: "More Information",
  backToTopLinkText: "Back to top",
  lastUpdatedNoDate: "This information updates once per month.",
  goLink: "Learn more about {{label}}",
  goLinkFull: "Read into full list of release types",
  dprInfoPage: {
    heading:
      "You may qualify for earlier release through Drug Program Release (DPR). What does that mean?",
    body: dprInfoPage,
  },
  importantDates: {
    dprBanner: {
      message:
        "**You may qualify for Drug Program Release (DPR)**. See how finishing a Major Program could move up your release dates.",
      linkText: "Learn more",
    },
    sectionHeader: "Your Important Dates",
    sectionSubHeader: `These are all of the projected release dates that the Time Computation Unit has calculated 
      for your sentence. These dates may change if you receive a disciplinary infraction and lose 
      release credits, or if your release credits are restored. You may also see some dates appear 
      or disappear depending on if you meet the qualifying criteria. **Tap the button under any of the dates below** 
      to learn more about that release date and its criteria.`,
    moreInfo: {
      heading: "Release Types, Their Requirements, and Restrictions",
    },
    pastDateMessage: `If this date has already passed, it means you have not met all the requirements yet. 
    Reviewing the criteria will show you what steps you still need to take.`,
    pastDateTag: "Only eligible if criteria are met",
    missingDateMessage: "No date on record",
    upcomingDateMessage: `Your date is coming up soon! Remaining compliant with
    the criteria is the best way to keep your date from changing.`,
    goLinkEligibility: "See which criteria you’ve met and what’s left to do",
    dates: {
      tprDate: {
        title: "Standard Transition Program (STP)",
        shortName: "STP",
        value: "{{tprDate, formatFullDate}}",
        approved: {
          info: `Great work! Time Comp confirmed you've met the criteria for earlier release through the Standard Transition Program.
          One last thing stands between you and the gate: **an approved home plan**. Get that finalized
          to walk out on this date. (Steer clear of disciplinary infractions, too — they can still
          put this date at risk.)`,
          upcomingInfo: `Great work! Time Comp confirmed you've met the criteria for the Standard Transition Program. Make sure that your **home plan is approved** in order to walk out on this date. (Steer clear of disciplinary infractions, too — they can still put this date at risk.)`,
          pastInfo: `If this date has already passed, it means you have not met all the requirements for release. Reviewing the criteria will show you what steps you still need to take.`,
          goLink: "What are the criteria to qualify for this date?",
        },
        tentative: {
          info: `**{{tprDate, formatFullDate}}** ({{tprDate, formatDateRangeFromToday(delimiter: ' and ')}} from today) is the earliest you could go home through the Standard Transition Program.
          This date is **tentative**, not approved yet — it only happens if you meet the criteria. To reach it, keep your focus on meeting the criteria. Tap below to learn how.`,
          pastInfo: `You may qualify to go home sooner than the date of your next release option. This date is **tentative**, and not guaranteed. To qualify, focus on meeting the criteria — tap below to learn how.`,
          value: `You may be eligible for release up to 90 days earlier through Transition Program Release`,
          goLink: "What do I need to do to qualify for this date?",
        },
      },
      dtpDate: {
        title: "Drug Transition Program (DTP)",
        shortName: "DTP",
        value: "{{dtpDate, formatFullDate}}",
        approved: {
          info: `Great work! Time Comp confirmed you've met the criteria for earlier release through the Drug Transition Program.
          One last thing stands between you and the gate: **an approved home plan**. Get that finalized
          to walk out on this date. (Steer clear of disciplinary infractions, too — they can still
          put this date at risk.)`,
          upcomingInfo: `Great work! Time Comp confirmed you've met the criteria for the Drug Transition Program. Make sure that your **home plan is approved** in order to walk out on this date. (Steer clear of disciplinary infractions, too — they can still put this date at risk.)`,
          pastInfo: `If this date has already passed, it means you have not met all the requirements for release. Reviewing the criteria will show you what steps you still need to take.`,
          goLink: "What are the criteria to qualify for this date?",
        },
        tentative: {
          info: `**{{dtpDate, formatFullDate}}** ({{dtpDate, formatDateRangeFromToday(delimiter: ' and ')}} from today) is the earliest you could go home through the Drug Transition Program.
          This date is **tentative**, not approved yet — it only happens if you meet the criteria. To reach it, keep your focus on meeting the criteria. Tap below to learn how.`,
          pastInfo: `You may qualify to go home sooner than the date of your next release option. This date is **tentative**, and not guaranteed. To qualify, focus on meeting the criteria — tap below to learn how.`,
          value: `You may be eligible for release up to 90 days earlier through Transition Program Release`,
          goLink: "What do I need to do to qualify for this date?",
        },
      },
      csbdDate: {
        title: "Community Supervision Begin Date (CSBD)",
        info: `A discretionary release up to 90 days before your ERCD. You must meet
        the criteria listed in ADCRR Department Order 1002. You may also hear
        this called a “Temporary Release” (TR) date.`,
        shortName: "CSBD",
        value: "{{csbdDate, formatFullDate}}",
      },
      ercdDate: {
        title: "Earned Release Credit Date (ERCD)",
        info: "The earliest date you can be released based on Earned Release Credits.",
        shortName: "ERCD",
        value: "{{ercdDate, formatFullDate}}",
      },
      sedDate: {
        title: "Sentence Expiration Date (SED, “100%”, “Flat Time”)",
        info: `The full term of your prison sentence (often called “100%” or “Flat Time”).
        You will be released on this date if you are not eligible for earlier release types. If you
        have to complete Community Supervision after your prison term, you must still agree to
        certain conditions of supervision.`,
        shortName: "SED",
        value: "{{sedDate, formatFullDate}}",
      },
      csedDate: {
        title: "Community Supervision End Date (CSED)",
        info: "The last day that you can be under ADCRR supervision for your current sentence.",
        shortName: "CSED",
        value: "{{csedDate, formatFullDate}}",
      },
      addDate: {
        title: "Absolute Discharge Date (ADD)",
        info: `The earliest date you can be released to Probation based on Earned Release Credits. 
        It applies to individuals whose sentence includes a term of probation right after their prison term.`,
        shortName: "ADD",
        value: "{{addDate, formatFullDate}}",
      },
      trToAddDate: {
        title: "Temporary Release to Absolute Discharge Date (TR to ADD)",
        info: `A discretionary release up to 90 days before your ADD (Absolute Discharge Date). 
        You must meet the criteria listed in ADCRR Department Order 1002. This is
        used for individuals who will be released to probation following the completion of 
        their prison term.`,
        shortName: "TR to ADD",
        value: "{{trToAddDate, formatFullDate}}",
      },
    },
    overlay: {
      closeLabel: "Close",
      overlayLinkText: "Learn more about {{label}}",
      tprDate: {
        approved: {
          eyebrow: "Standard Transition Program",
          heading:
            "What to focus on before your release date of {{tprDate, formatFullDate}}.",
          body: `Here's what to keep in mind between now and then.

**Start now**
- Get your home plan approved. The sooner, the better! Starting to work on this ASAP is essential to receiving your full 90 days.
  - _**One thing to know:** This app can’t yet update to show the status of your Home Plan. You will see the previous bullet point, even if your COIII already told you that yours has been approved. If you’re not sure about the status of your Home Plan, check with your COIII._

**Watch out for**
- Disciplinary incidents in the next 6 months can put your date at risk
- Being removed from a major program can affect your eligibility
- Staying at Medium or Minimum custody`,
          upcomingBody: `Here's what to keep in mind between now and then.
- Make sure that your home plan is completed and approved
  - _**One thing to know:** This app can’t yet update to show the status of your Home Plan. You will see the previous bullet point, even if your COIII already told you that yours has been approved. If you’re not sure about the status of your Home Plan, check with your COIII._
- Disciplinary incidents can still put your date at risk
- Being removed from a major program can affect your eligibility
- You must stay at Medium or Minimum custody`,
        },
        tentative: {
          eyebrow: "",
          heading: "Standard Transition Program",
          body: `To be released on your STP date, you must meet the following criteria:

1. You must sign the Transition Program agreement form — talk to your COIII in order to do this.
2. You must be classified as Medium or Minimum custody.
3. You must complete the Mandatory Literacy requirement, unless you have an exemption.
4. You can’t have any felony holds, felony detainers, or felony warrants.
5. You must not have been found guilty of any Major Class A or Class B disciplinary rule violations within the last 6 months. You also cannot have any Major Violent rule violations during your current incarceration. Even if you qualified, getting a new infraction could cause you to lose your STP date.
6. You cannot have refused or been removed from a major program for poor behavior within the last 18 months, unless you have since successfully reenrolled and completed it.
7. You must have an approved home plan — starting to work on this ASAP is essential to receiving your full 90 days.
8. You can’t have any past arrests, convictions, or requirements to register for sex offenses.
9. You can’t have a history of Dangerous Crimes Against Children (A.R.S. §13-705).
10. If you have participated in the Transition Program before, you must wait at least 24 months after your last [CSED]({{csedLinkUrl}}) date before being eligible again.
11. You must be a US Citizen or a legal permanent resident without an ICE detainer.
`,
        },
      },
      dtpDate: {
        approved: {
          eyebrow: "Drug Transition Program",
          heading:
            "What to focus on before your release date of {{dtpDate, formatFullDate}}.",
          body: `Here's what to keep in mind between now and then.

**Start now**
- Get your home plan approved. The sooner, the better! Starting to work on this ASAP is essential to receiving your full 90 days.
  - _**One thing to know:** This app can’t yet update to show the status of your Home Plan. You will see the previous bullet point, even if your COIII already told you that yours has been approved. If you’re not sure about the status of your Home Plan, check with your COIII._


**Watch out for**
- Disciplinary incidents in the next 6 months can put your date at risk
- Being removed from a major program can affect your eligibility
- Staying at Medium or Minimum custody`,
          upcomingBody: `Here's what to keep in mind between now and then.
- Make sure that your home plan is completed and approved
  - _**One thing to know:** This app can’t yet update to show the status of your Home Plan. You will see the previous bullet point, even if your COIII already told you that yours has been approved. If you’re not sure about the status of your Home Plan, check with your COIII._
- Disciplinary incidents can still put your date at risk
- Being removed from a major program can affect your eligibility
- You must stay at Medium or Minimum custody`,
        },
        tentative: {
          eyebrow: "",
          heading: "Drug Transition Program",
          body: `The Drug Transition Program (DTP) is for people serving sentences only for qualifying drug possession or use offenses. To qualify, you will need to meet the following criteria:

1. You must sign the Transition Program agreement form.
2. You must be classified as Medium or Minimum custody.
3. You must at least be enrolled in Functional Literacy — but to be released on your earliest possible date, you must complete it (see previous question).
4. You can’t have any felony holds, felony detainers, or felony warrants
5. You can’t be found guilty of any Class A or Class B major disciplinary rule violations within 6 months of your CSBD / TR to ADD. Even if you qualified, getting a new major disciplinary infraction could cause you to lose your DTP date.
6. You cannot have refused or been removed from a major program for poor behavior within the last 18 months, unless you later successfully reenrolled and completed it.
7. You need a home plan that gets approved ASAP.
8. You can’t have any past arrests, convictions, or requirements to register for sex offenses.
9. You can’t have a history of Dangerous Crimes Against Children (A.R.S. §13-705).
10. If you have participated in the Transition Program before, it must have been at least 24 months since your last [CSED]({{csedLinkUrl}}).
11. You must be a US Citizen or legal permanent resident without an ICE detainer.
12. You must be up to date with any restitution payments.
`,
        },
      },
    },
  },
  openAll: "Open all content",
  closeAll: "Close all content",
  importantDatesInfoPage: {
    filterContent: "Filter content by:",
    personalDates: "My Release Dates",
    allDates: "All Release Types",
    generalFAQ: {
      about: {
        header: "General Release Information",
        questions: {
          whySoMany: {
            header: "Why do I have so many different release dates?",
            content: `Arizona has several different ways someone can be released, and each one has its own calculation.

- **Transition Release (STP or DTP)** — the earliest possible release, up to 90 days before your next eligible earliest release type and date.
- **CSBD or TR to ADD** — release up to about 77 days before your ERCD based on specific program completions.
- **ERCD or ADD** — release based on earned credits, usually around 85% of your sentence.
- **SED** — 100% of your sentence.
- **CSED** — when your community supervision ends.

**Not all of these release types apply to everyone.** The release type and date you see on your homepage are the ones that apply to you. The page you're on now explains what each one means. Tap on "My Release Dates" at the top of this page to read about the release types that apply to you.`,
          },
          datesNotMatchingTimeComp: {
            header:
              "The dates in the app don't match my time comp paperwork. Why?",
            content: `This usually happens because something changed after your time comp paperwork was printed. The app shows what's currently in the computer system that your COIII uses, which is updated more often than the printed paperwork.

If your dates have changed, the app should be the more recent source. But if something looks wrong, talk to your COIII — they can check the system and write to Time Comp if there's a real problem.`,
          },
          whyDatePushedBack: {
            header: "Why did my release date get pushed back?",
            content: `The most common reason is getting a disciplinary violation, where the punishment included losing earned release credits. Losing credits affects every date *except* your **Sentence Expiration Date (SED)**, which is 100% of your sentence and doesn't move.

Other reasons your date might change:

- A new charge was added to your case.
- A Time Comp audit found something that needed to be corrected.
- You didn't pass mandatory literacy.

If your date changed and you're not sure why, talk to your COIII.`,
          },
          disciplinaryViolation: {
            header:
              "I got a disciplinary violation. How does that affect my date?",
            content: `It depends on the type of violation and which date you're asking about.

- **Transition Release (STP/DTP):** You can't have a Class A or Class B major violation within 6 months of your CSBD or TR to ADD date (those are usually the next earliest release types after Transition Release). If you're within that 6-month window, the violation could mean that you lose your Transition date.
- **CSBD / TR to ADD, ERCD:** If the punishment for the violation includes losing earned release credits, these dates may move further away.
- **SED:** Your SED is 100% of your sentence, so it doesn't change.

If you're not sure how a specific violation will affect your dates, talk to your COIII.`,
          },
          detainer: {
            header: "I have a detainer. Does that affect my dates?",
            content: `It depends on the type of detainer hold you have.

- **Felony holds, felony detainers, or felony warrants** make you ineligible for Transition Release (both STP and DTP) and for CSBD / TR to ADD.
- **An ICE detainer** also makes you ineligible for early release programs.

A detainer does not change your ERCD or SED. Those dates are still yours, but you may be picked up by another agency when you leave.

If you have questions about a specific detainer, talk to your COIII.`,
          },
          mandatoryLiteracy: {
            header: `Do I have to finish mandatory literacy ("the mandate") to be released?`,
            content: `For most early release types, yes — unless you have an exemption. Here's how it works for each release type:

- **STP:** You must complete mandatory literacy (or have an exemption).
- **DTP:** You must at least be enrolled in mandatory literacy — but to be released on your earliest possible date, you must complete it. This is because all other early release types require you to complete mandatory literacy.
- **CSBD / TR to ADD:** You must complete mandatory literacy, or have an exemption.
- **ERCD:** You must complete mandatory literacy, or have an exemption.

If you don't pass the mandate, you can't be released on these release types. You will stay in prison until you reach your **Sentence Expiration Date (SED)** — which is 100% of your sentence.

Most people who have less than 6 months between when they arrive at ADCRR and their ERCD are exempt from mandatory literacy.`,
          },
          passedMandatoryLiteracy: {
            header:
              "I just passed Mandatory Literacy. Why hasn't my date changed yet?",
            content: `Your dates already assume you will pass mandatory literacy. So when you actually pass it, your dates usually stay the same.

What changes is your *eligibility* — you've now met one of the requirements you needed to meet to be released on those dates. The date itself was already there.

If you think your date should have changed for another reason, talk to your COIII.`,
          },
        },
      },
    },
  },
  importantDatesFAQ: {
    tprDate: {
      header: "Standard Transition Program (STP)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content:
            "The Standard Transition Program (STP) allows for release up to **90 days before your next earliest eligible release date** if you are willing to attend a program while in the community. It is designed to help people transition to the community earlier. You may also hear it called “Transition Release” or “TPR”. In this section, we call this type of release STP.",
        },
        stpVsDtp: {
          header:
            "What’s the difference between Standard Transition Program (STP) and Drug Transition Program (DTP)?",
          content: `Both let you leave prison up to 90 days early if you meet the criteria and agree to attend a program in the community. The main difference is who can get them:

- **Drug Transition Program (DTP)** is only for people whose current sentence is *only* for certain drug possession or use charges. Nothing else can be in your file.
- **Standard Transition Program (STP)** is for others who meet the criteria, as long as you don’t have a disqualifying conviction.

You can only qualify for one or the other — not both. If you qualify for DTP, you cannot also get STP.`,
        },
        senateBill: {
          header: `Is “Transition Release” the same thing as a “Senate Bill”?`,
          content: `Transition Release is just *one type* of Senate Bill, but it is not the only one. A Senate Bill is just a law passed by the Arizona government. Transition Release exists because the legislature passed a law (A.R.S. §31-281) that allows you to release up to 90 days early if you meet all the criteria for Transition Release.

When people on the yard say “Senate Bill,” they often mean Transition Release — but the term can mean other things too.`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `Most people can qualify for this release type unless you have been convicted of certain crimes now or in the past. The next two sections talk about ineligible crimes.

The Department typically begins reviewing cases for eligibility up to 7 months before the earliest release date.
`,
        },
        toBeReleasedOnThisDate: {
          header: "What do I need to do in order to be released on this date?",
          content: `To be released on your STP date, you must meet the following criteria:

- You must sign the Transition Program agreement form — talk to your COIII in order to do this.
- You must be classified as Medium or Minimum custody.
- You must complete the Mandatory Literacy requirement, unless you have an exemption.
- You can’t have any felony holds, felony detainers, or felony warrants.
- You must not have been found guilty of any Major Class A or Class B disciplinary rule violations within the last 6 months. You also cannot have any Major Violent rule violations during your current incarceration. Even if you qualified, getting a new infraction could cause you to lose your STP date.
- You cannot have refused or been removed from a major program for poor behavior within the last 18 months, unless you have since successfully reenrolled and completed it.
- You must have an approved home plan — starting to work on this ASAP is essential to receiving your full 90 days.
- You can’t have any past convictions or requirements to register for sex offenses.
- You can’t have a history of Dangerous Crimes Against Children (A.R.S. §13-705).
- You also cannot have other disqualifying convictions. To see which convictions disqualify you, read <AccordionOpener panelId="disqualifyingConvictions">What convictions would disqualify me from Transition Release?</AccordionOpener>, or DO 1002, Attachment A.
- If you have participated in the Transition Program before, you must wait at least 24 months after your last [CSED](#csedDate) date before being eligible again.
- You must be a US Citizen or a legal permanent resident without an ICE detainer.`,
        },
        disqualifyingConvictions: {
          header:
            "What convictions would disqualify me from Transition Release?",
          content: `You are not eligible for Standard Transition Release if you have ever been convicted of the following crimes, unless you committed them as a juvenile (when you were 18 or younger):

- Murder (first or second degree)
- Kidnapping
- Sex offenses
- Armed Robbery or Burglary 1st Degree
- Arson

For a more detailed list of the specific crimes that would disqualify you, please see ADCRR Department Order 1002, Attachment A. (You can find this in the FYI app, under the Department Orders section. The attachments are at the end of the document.) You can also look up ARS §31-281, the law that defines Transition Program Release, in the Law Library. It may also be available on your tablet through LexisNexis.`,
        },
        whyNoDate: {
          header: "Why don’t I see a Transition Release date on my homepage?",
          content: `If you don’t see a Transition date, one of two things is true:

- **You’ve never had a Transition Release (STP or DTP) date.** This usually means your current charge or criminal history makes you ineligible. The criteria are listed under <AccordionOpener panelId="toBeReleasedOnThisDate">What do I need to do in order to be released on this date?</AccordionOpener>. The types of convictions that prevent you from being eligible for Transition Release are listed <AccordionOpener panelId="disqualifyingConvictions">here</AccordionOpener>.
- **You used to have a date, but it was removed.** Your charge didn’t disqualify you, but when Time Comp audited your file, they found you did not meet the criteria. The most common reasons for denial are getting a Class A or B disciplinary ticket within the last 6 months, or being at a custody level other than Medium or Minimum.`,
        },
        mandatoryLiteracy: {
          header: `Do I have to finish mandatory literacy (“the mandate”) to get out on this date?`,
          content: `Yes, you must complete mandatory literacy, or have an exemption.

If you don’t pass the mandate, you can’t be released on these release types. You will stay in prison until you reach your **Sentence Expiration Date (SED)** — which is 100% of your sentence.`,
        },
        tentativeDate: {
          header: `My date says “tentative.” What does that mean?`,
          content: `A “tentative” date means Time Comp has not yet officially reviewed and approved the release type and date. You may still get released on this date, but it’s not final yet.

Time Comp usually starts reviewing cases around 7 months before the earliest release date. Once they finish reviewing, your date will either be marked **approved** or removed.

While your date is tentative, the best thing to do is focus on meeting the criteria — stay out of trouble, work on your home plan, and finish anything that’s still required.`,
        },
        howToKnowApproved: {
          header:
            "How do I know if my Transition Release date is still tentative or has been approved?",
          content: `Look at the homepage of this app (where dates are listed), and find the section about Standard Transition Program. If it says “you may be eligible…” and that your date is tentative, the date is still tentative.

Once your date is approved, the Standard Transition Program section will show your Transition Release date in big letters, along with a reminder to work on your Home Plan.`,
        },
        canLoseTentativeDate: {
          header: "Can I lose a tentative date?",
          content: `Yes. When Time Comp reviews your case, they may determine you don’t meet all the criteria. If that happens, the date will be removed. The most important thing you can do is focus on meeting the criteria so that when Time Comp reviews you, you’re in the best position you can be.`,
        },
        canLoseApprovedDate: {
          header: "Can I lose an approved date?",
          content: `Yes, but it’s harder to lose an approved date. If your date is approved, it means Time Comp confirmed you met all the criteria at the time when they reviewed you.

You can still lose an approved date if you get a major disciplinary violation between the time your date is approved and the day you’re released. To keep your date, focus on staying out of trouble during that window. Work on submitting your home plan so that you’re ready for release.`,
        },
        dateGone: {
          header: "I had an STP date and now it’s gone. What happened?",
          content: `The most likely reason is that Time Comp reviewed your case and decided you don’t meet all the criteria for Transition Release. This can happen even if the date showed up earlier — that’s because Time Comp’s review is the final word on eligibility.

If this happened to you and you want to know exactly why, talk to your COIII. They can help you understand what changed and whether there’s anything you can do about it.`,
        },
        ifIAmReleased: {
          header: "If I'm released on STP, what does that mean for me?",
          content: `If you are released on STP, you will begin community supervision early. During the Transition Program Release period (the up to 90 days before you reach your next release date), you will need to regularly attend a program in the community, and report to a community supervision officer.

If you violate the conditions of your supervision while on Transition Program Release, you can be returned to prison to serve the remainder of your sentence until your next eligible release date.`,
        },
      },
    },
    dtpDate: {
      header: "Drug Transition Program (DTP)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content: `The Drug Transition Program (DTP) is a special version of the "Transition Program" designed for individuals serving sentences only for specific drug possession or use offenses. **This program allows you to be released to the community up to 90 days before your earliest eligible release date**, if you agree to participate in required transition programs while under supervision.

Because DTP is a specific category of early release, if you qualify for and are approved through this drug-specific track, you cannot also qualify for the [Standard Transition Program (STP)](#tprDate).

The primary goal of DTP is to help you successfully re-enter the community by providing early access to support services and treatment.
`,
        },
        stpVsDtp: {
          header:
            "What’s the difference between Standard Transition Program (STP) and Drug Transition Program (DTP)?",
          content: `Both let you leave prison up to 90 days early if you meet the criteria and agree to attend a program in the community. The main difference is who can get them:

- **Drug Transition Program (DTP)** is only for people whose current sentence is *only* for certain drug possession or use charges. Nothing else can be in your file.
- **Standard Transition Program (STP)** is for others who meet the criteria, as long as you don’t have a disqualifying conviction.

You can only qualify for one or the other — not both. If you qualify for DTP, you cannot also get STP.`,
        },
        senateBill: {
          header: `Is "Transition Release" the same thing as a "Senate Bill"?`,
          content: `Transition Release is just *one type* of Senate Bill, but it is not the only one. A Senate Bill is just a law passed by the Arizona government. Transition Release exists because the legislature passed a law (A.R.S. §31-281) that allows you to release up to 90 days early if you meet all the criteria for Transition Release.

When people on the yard say "Senate Bill," they often mean Transition Release — but the term can mean other things too.`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `People convicted of particular drug use/possession crimes, who also meet the rest of the criteria. Those crimes are:

- Possession or use of Marijuana (A.R.S. §13-3405(A)(1))
- Possession or use of Dangerous Drug (A.R.S. §13-3407(A)(1))
- Possession or use of a Narcotic Drug (A.R.S. §13-3408(A)(1))
- Possession or use of Drug Paraphernalia (A.R.S. §13-3415(A))

Please note that in order to qualify for DTP, your current sentence can _only_ be for drug possession/use. For example, someone convicted of marijuana possession _and_ another charge like assault or burglary will not qualify for DTP. However, you may still qualify for another version of Transition Program Release called [Standard Transition Program (STP)](#tprDate) if you meet those requirements.

The Department typically begins reviewing cases for eligibility up to 7 months before the next earliest release date. If you want to read the statutes like A.R.S. §13-3405(A)(1), you can find them in the Law Library or on your tablet through LexisNexis.`,
        },
        toBeReleasedOnThisDate: {
          header: "What do I need to do in order to be released on this date?",
          content: `- You must sign the Transition Program agreement form.
- You must be classified as Medium or Minimum custody.
- You must at least be enrolled in Functional Literacy.
- You can’t have any felony holds, felony detainers, or felony warrants.
- You can’t be found guilty of any Class A or Class B major disciplinary rule violations within 6 months of your CSBD / TR to ADD. Even if you qualified, getting a new major disciplinary infraction could cause you to lose your DTP date.
- You cannot have refused or been removed from a major program for poor behavior within the last 18 months, unless you later successfully reenrolled and completed it.
- You need a home plan that gets approved ASAP (see <AccordionOpener panelId="startHomePlanEarly">next question</AccordionOpener>).

- You can’t have any past convictions or requirements to register for sex offenses.
- You can’t have a history of Dangerous Crimes Against Children (A.R.S. §13-705).
- You also cannot have other disqualifying convictions. To see which convictions disqualify you, read <AccordionOpener panelId="disqualifyingConvictions">What convictions would disqualify me from Transition Release?</AccordionOpener>, or DO 1002, Attachment B.
- If you have participated in the Transition Program before, it must have been at least 24 months since your last CSED.
- You must be a US Citizen or legal permanent resident without an ICE detainer.
- You must be up to date with any restitution payments.
`,
        },
        disqualifyingConvictions: {
          header:
            "What convictions would disqualify me from Transition Release?",
          content: `You are not eligible for Drug Transition Release if you have ever been convicted of the following crimes, unless you committed them as a juvenile (when you were 18 or younger):
- Murder (first or second degree)
- Kidnapping
- Aggravated assault
- Sex offenses
- Armed Robbery or Burglary 1st Degree
- Arson

For a more detailed list of the specific crimes that would disqualify you, please see ADCRR Department Order 1002, Attachment B. (You can find this in the FYI app, under the Department Orders section. The attachments are at the end of the document.) You can also look up ARS §31-281, the law that defines Transition Program Release, in the Law Library. It may also be available on your tablet through LexisNexis.`,
        },
        startHomePlanEarly: {
          header: `Why is it important to start my home plan early?`,
          content: `To get your full 90-day release, you need an approved home plan. Start working on this as soon as you can to avoid delays. If you don’t have a place to go, you might still be released, but that doesn’t mean you can go anywhere you want. You’ll be taken to the Community Corrections Office (CCO) where you may stay in a reentry center or transitional housing facility until a permanent residence is found. So no matter what, you still need a place that’s approved. **Starting early ensures you know exactly where you are going and prevents any last-minute loss of your early release time.**`,
        },
        whyNoDate: {
          header: "Why don’t I see a Transition Release date on my homepage?",
          content: `If you don’t see a Transition date, one of two things is true:

- **You’ve never had a Transition Release (STP or DTP) date.** This usually means your current charge or criminal history makes you ineligible. The criteria are listed under <AccordionOpener panelId="toBeReleasedOnThisDate">What do I need to do in order to be released on this date?</AccordionOpener>. 
- **You used to have a date, but it was removed.** Your charge didn’t disqualify you, but when Time Comp audited your file, they found you did not meet the criteria. The most common reasons for denial are getting a Class A or B disciplinary ticket within the last 6 months, or being at a custody level other than Medium or Minimum.`,
        },
        mandatoryLiteracy: {
          header: `Do I have to finish mandatory literacy ("the mandate") to get out on this date?`,
          content: `You must at least be enrolled in mandatory literacy — but to be released on your earliest possible date, you must complete it. This is because all other early release types require you to complete mandatory literacy.

If you don’t pass the mandate, you can’t be released on these release types. You will stay in prison until you reach your **Sentence Expiration Date (SED)** — which is 100% of your sentence.`,
        },
        tentativeDate: {
          header: `My date says "tentative." What does that mean?`,
          content: `A "tentative" date means Time Comp has not yet officially reviewed and approved the release type and date. You may still get released on this date, but it’s not final yet.

Time Comp usually starts reviewing cases around 7 months before the earliest release date. Once they finish reviewing, your date will either be marked **approved** or removed.

While your date is tentative, the best thing to do is focus on meeting the criteria — stay out of trouble, work on your home plan, and finish anything that’s still required.`,
        },
        howToKnowApproved: {
          header:
            "How do I know if my Transition Release date is still tentative or has been approved?",
          content: `Look at the homepage of this app (where dates are listed), and find the section about Drug Transition Program. If it says "you may be eligible…" and that your date is tentative, the date is still tentative.

Once your date is approved, the Drug Transition Program section will show your Transition Release date in big letters, along with a reminder to work on your Home Plan.`,
        },
        canLoseTentativeDate: {
          header: "Can I lose a tentative date?",
          content: `Yes. When Time Comp reviews your case, they may determine you don’t meet all the criteria. If that happens, the date will be removed. The most important thing you can do is focus on meeting the criteria so that when Time Comp reviews you, you’re in the best position you can be.`,
        },
        canLoseApprovedDate: {
          header: "Can I lose an approved date?",
          content: `Yes, but it’s harder to lose an approved date. If your date is approved, it means Time Comp confirmed you met all the criteria at the time when they reviewed you.

You can still lose an approved date if you get a major disciplinary violation between the time your date is approved and the day you’re released. To keep your date, focus on staying out of trouble during that window. Work on submitting your home plan so that you’re ready for release.`,
        },
        dateGone: {
          header: "I had a DTP date and now it’s gone. What happened?",
          content: `The most likely reason is that Time Comp reviewed your case and decided you don’t meet all the criteria for Transition Release. This can happen even if the date showed up earlier — that’s because Time Comp’s review is the final word on eligibility.

If this happened to you and you want to know exactly why, talk to your COIII. They can help you understand what changed and whether there’s anything you can do about it.`,
        },
        ifIAmReleased: {
          header: "If I'm released on DTP, what does that mean for me?",
          content: `Under DTP, you begin your term of community supervision up to 90 days early. During this transition period, you must report regularly to a Community Corrections Officer and will remain under the jurisdiction of the ADCRR.

You are required to attend mandatory community-based programs, which may include substance abuse treatment and case management services, until you reach your formal [Community Supervision Begin Date (CSBD)](#csbdDate-trToAddDate).
`,
        },
      },
    },
    "csbdDate-trToAddDate": {
      header:
        "Community Supervision Begin Date (CSBD) or Temporary Release to Absolute Discharge Date (TR to ADD)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content: `This is a release up to 90 days earlier than ERCD (for most people, it’s ~77 days earlier), which can be granted if you meet <AccordionOpener panelId="toBeReleasedOnThisDate">the criteria</AccordionOpener>.

If your sentence includes a term of Probation following your release, this date is officially called Temporary Release to Absolute Discharge Date (TR to ADD). Be careful not to confuse “Temporary Release” with [“Transition Release” (TPR)](#tprDate), as they are different programs with different rules.`,
        },
        twoDifferentNames: {
          header:
            "Why can there be two different names for this date (CSBD vs. TR to ADD)?",
          content: `If you have a Probation term after your current prison sentence, this will be called your “Temporary Release to Absolute Discharge Date”, or TR to ADD. That is because when the “Temporary Release” period is over, you will be “Discharged” from ADCRR, over to the County that will supervise you on Probation.

If you have Community Supervision after your prison sentence, the release type is referred to as your CSBD. If you are released on this release type, and follow your Conditions of Supervision (like reporting as directed to your supervision officer), you would then be on Community Supervision until your Community Supervision End Date (CSED).
`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `Most people whose crime was committed on/after January 1, 1994, can qualify if they meet the criteria. The law that created the rules after that date is often called “Truth in Sentencing,” or TIS.`,
        },
        toBeReleasedOnThisDate: {
          header: `What do I need to do in order to be released on this date?`,
          content: `In order to be released on your CSBD or TR to ADD, you must meet these requirements:

- You can’t have any past arrests, convictions, or requirements to register for sex offenses.
- You can’t have a history of Dangerous Crimes Against Children (A.R.S. 13-705).
- You must be classified as Medium or Minimum custody.
- You can’t have any felony holds, felony detainers, or felony warrants.
- You must meet the Mandatory Literacy requirement, unless you have an exemption.
- You can’t have been sent back to prison for a supervision violation or revocation after already being released on your current sentence.
- If you are a foreign national, you cannot have an ICE detainer.
- You can’t be released on your CSBD without an approved program or placement from Community Corrections (note: this requirement does not apply to TR to ADD releases)

Please note that Temporary Releases (TR) are at the discretion of the ADCRR Director. This means that you can be denied release on this date, even if you meet all the criteria. You can find more information about discretionary TR by looking up A.R.S. §§31-233(A)(B); 41-1604.11 in the Law Library, or on your tablet through LexisNexis.

Please also see ADCRR Department Order 1002, section 8.1, to learn more about this. You can find it in the FYI app, under the Department Orders section.
`,
        },
        mandatoryLiteracy: {
          header: `Do I have to finish mandatory literacy (“the mandate”) to get out on this date?`,
          content: `Yes, you must complete mandatory literacy, or have an exemption.

If you don’t pass the mandate, you can’t be released on these release types. You will stay in prison until you reach your **Sentence Expiration Date (SED)** — which is 100% of your sentence.`,
        },
        ifIAmReleased: {
          header:
            "If I’m released on my CSBD or TR to ADD, what does that mean for me?",
          content: `If you are released on your CSBD or TR to ADD, you move to supervision in the community, reporting to a Community Reentry Officer. If you don’t meet requirements (for example: refuse to sign, or haven’t met Mandatory Literacy requirement), you may remain in prison past your CSBD or TR to ADD — either until you meet the CSBD requirements, or reach the next release date whose requirements you meet.`,
        },
      },
    },
    "ercdDate-addDate": {
      header:
        "Earned Release Credit Date (ERCD) or Absolute Discharge Date (ADD)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content: `The Earned Release Credit Date (ERCD) or Absolute Discharge Date (ADD) is the earliest date you can leave prison based just on Earned Release Credits. For most people sentenced after 1994, this is at the earliest when you have served 85.7% of your sentence. Some offenses have different rules (for example, flat-time).

Earned Release Credits are given for time served, good behavior, and program participation.
`,
        },
        twoDifferentNames: {
          header:
            "Why can there be two different names for this date (ERCD or ADD)?",
          content: `If you have a probation term after your current prison sentence, this will be called your Absolute Discharge Date, or ADD. That is because you are being “Discharged” from ADCRR to the County that will supervise you on Probation. If you have a term of Community Supervision after your current prison sentence, this is called your ERCD.
`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `Most people sentenced under Truth in Sentencing (after January 1, 1994), unless you are serving flat-time (day-for-day), or your specific crime doesn’t allow for release credits (certain violent or sex offenses).`,
        },
        percent: {
          header: "Where does the 85.7% come from?",
          content: `Most people sentenced under Truth in Sentencing are eligible to earn 1 day of Earned Release Credit for every 6 days that they serve. If you don’t get any disciplinary infractions that remove your Credits, this means that you would serve 6/7ths of your sentence. 6 divided by 7 is 85.7%.

Note that some people serving time for _only_ non-violent drug possession or use crimes may be eligible for release after serving just 70% of their sentence. This is because they are eligible to earn more release credits — 3 for every 7 days served.`,
        },
        toBeReleasedOnThisDate: {
          header: "What do I need to do in order to be released on this date?",
          content: `As long as your offense allows you to earn release credits:

- Stay eligible to earn credits (avoid major disciplinary infraction, participate in assigned programs, stay out of max custody)
- Meet or be exempt from any literacy/program requirements

Talk to your COIII to understand your program and Mandatory Literacy requirements. Most people who have less than 6 months between the date they arrive at ADCRR and their ERCD are exempt from the Mandatory Literacy requirement.
`,
        },
        mandatoryLiteracy: {
          header: `Do I have to finish mandatory literacy (“the mandate”) to get out on this date?`,
          content: `Yes, you must complete mandatory literacy, or have an exemption.

If you don’t pass the mandate, you can’t be released on these release types. You will stay in prison until you reach your **Sentence Expiration Date (SED)** — which is 100% of your sentence.`,
        },
        ifIAmReleased: {
          header: "If I’m released on this date, what would that mean for me?",
          content: `If released at your ERCD or ADD, you begin serving the Community Supervision portion of your sentence, or your Probation sentence, in the community. Conditions of supervision apply, including reporting to an officer and possibly electronic monitoring.
`,
        },
      },
    },
    sedDate: {
      header: "Sentence Expiration Date (SED; 100% date)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content: `This is your "max out" date unless you refuse to sign conditions of your supervision.`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `Almost everyone has an SED. The two groups who do not are:

- People serving life sentences, and
- People who were released and later returned to prison on a supervision violation — they must stay in prison until their CSED.
`,
        },
        toBeReleasedOnThisDate: {
          header: "What do I need to do in order to be released on this date?",
          content: `If you are still in prison when you reach your SED, there is only one requirement for release: You must sign your Conditions of Supervision. If you refuse to sign, you will stay in prison until you reach your Community Supervision End Date (CSED).`,
        },
        mandatoryLiteracy: {
          header: `Do I have to finish mandatory literacy ("the mandate") to get out on this date?`,
          content: `No, you can be released after serving 100% of your sentence even if you have not completed mandatory literacy.`,
        },
        ifIAmReleased: {
          header: "If I'm released on this date, what would that mean for me?",
          content: `If you are released on your SED, it means you have finished 100% of your prison time, but you still have to complete the Community Supervision or Probation part of your sentence. To leave the yard on this date, you must sign and agree to the Conditions of Supervision. Once you sign and are released, you will finish the rest of your supervision time in the community until you reach your final Community Supervision End Date (CSED).

It is important to know that if you refuse to sign these conditions, you will not be released; instead, you will be required to serve your entire supervision term inside the prison until your CSED.
`,
        },
      },
    },
    csedDate: {
      header: "Community Supervision End Date (CSED)",
      questions: {
        whatDoesThisMean: {
          header: "What does this mean?",
          content: `The CSED is the date when you are no longer under ADCRR custody. If you have a CSED, it means that you have a term of Community Supervision after your prison sentence. But, the CSED can mean different things depending on whether you sign and agree to your Conditions of Supervision, or if you refuse to sign and remain in prison.`,
        },
        signConditions: {
          header: "What if I sign and agree to my Conditions of Supervision?",
          content: `If you agree to your conditions and are released (on your ERCD or SED), you will serve the rest of your time in the community. As long as you follow the rules and avoid violations, your CSED is the date you stop reporting to your Community Corrections Officer (CCO).

While on Community Supervision, you can be revoked for a violation. If this happens, you may be returned to prison, but you cannot be held past your CSED unless you have picked up a new criminal charge.`,
        },
        doNotSignConditions: {
          header:
            "What if I _do not_ want to sign my Conditions of Supervision?",
          content: `If you **choose** not to sign your Conditions of Supervision when you reach your release date (like your ERCD or SED), you will not be released. Instead, you will remain in prison to serve your supervision term behind bars until you reach your CSED. Once you hit your CSED, you must be released unless you have picked up a new criminal charge while in custody (such as an aggravated assault or possession of contraband).
`,
        },
        whoHasThisDate: {
          header: "Who has this date?",
          content: `Most people sentenced after 1994 have a "Community Supervision" requirement. If the judge gave you Probation instead of Community Supervision, you will not have a CSED.
`,
        },
        howIsThisDateCalculated: {
          header: "How is this date calculated?",
          content: `Community Supervision is a mandatory period of supervision that follows your time in prison. Your Community Supervision is a fixed length of time (per A.R.S. §13-603(I)): 1 day for every 7 days of your original sentence (or around 15% of the total sentence). This total length of time remains exactly the same, no matter when you are released.

The CSED is calculated by adding the length of your Community Supervision to your Earned Release Credit Date. This means that your CSED can change over the course of your incarceration if you get a disciplinary infraction and lose Release Credits, or have Credits restored.

If you lose all of your Release Credits and serve 100% of your sentence, the latest that your CSED can be is 115% of your original sentence time.

Please note that time you spend on [Temporary Release](#csbdDate-trToAddDate) (the time between your CSBD and ERCD) or on early release through the [Transition Program](#tprDate) (STP/DTP) does not count towards your Community Supervision term. If you are released on one of the dates before your ERCD, you will spend less time in prison, but will be reporting to a Community Supervision officer for longer. The clock only starts on your Community Supervision term once you reach your ERCD.`,
        },
        sedVsCsed: {
          header: "What's the difference between my SED and my CSED?",
          content: `Your **SED (Sentence Expiration Date)** is when you finish 100% of your prison sentence. If you are still in prison when you reach your SED, you are released that day — as long as you sign your Conditions of Supervision.
          Your **CSED (Community Supervision End Date)** is when your supervision ends and you are no longer under ADCRR custody at all.

The two dates are different because most sentences include a period of community supervision *after* the prison part is over. That community supervision time is added to your ERCD (if you have one) or your SED (if you don't have an ERCD) to get your CSED. **This means that for some people, if your ERCD is early enough, then your CSED can fall before your SED.**

If you refuse to sign your Conditions of Supervision at your SED, you stay in prison until your CSED. Staying in prison until your CSED is what people sometimes call "killing your number".`,
        },
      },
    },
  },
  ion: {
    banner: {
      message: `**You can now sign up for the Inside Out Network (ION).** Find and message organizations on the outside that help with housing, jobs, healthcare, and more. See your Peer Support Specialist, Unit Librarian, or COIII to sign up at your Unit Library. If you can’t use a library computer yourself, ask your COIII for help.`,
      linkText: "Learn more",
    },
    infoPage: {
      heading: "Learn more about the Inside Out Network (ION)",
      body: ionInfoPage,
    },
  },
  classificationPoints: {
    cta: {
      heading: "Classification",
      card: {
        heading: "See your Points and Levels",
        description:
          "See your current Custody and Internal Risk points and levels. Learn what affects them and what they mean for you",
        linkText: "View Classification",
      },
    },
    page: {
      lastUpdated:
        "We last checked your record on {{lastUpdatedDate, formatFullDate}}. Your points and levels only change when you have a classification review.",
      heading: "My Classification",
      values: {
        cuLevel: "Custody Level",
        cuPoints: "Custody Points",
        irLevel: "Internal Risk Level",
        irPoints: "Internal Risk Points",
      },
      initialClassBadge: "Initial Classification (from Intake)",
      initialClassIntro,
      reclassIntro,
      noClassIntro,
      updateWarning: `**The points here are from your last classification review. They stay the same until your next review.** 
Finishing a program or going a long time without a ticket does not change them right away. [Why haven't my points changed?]({{faqPageUrl}})`,
      explainerCard: {
        heading: "What do these numbers mean?",
        body: `- You have two scores: Custody and Internal Risk. They are separate. They are not added together.
- Your Custody Level affects which yards you are eligible to be housed at. 
- Your Internal Risk level affects what job you are eligible for, and where you can work.
- Your points come from more than tickets. Your charges, your past record, and your age count too. You can have points even if you have never had a ticket. 
- More points means a higher level. Your points guide your level, but staff may “override” you to a higher or lower level.`,
      },
      faqLink: "Learn more about how Classification works",
      pointsAccordion: {
        lower: {
          header: "What lowers my points?",
          content: lowerPoints,
        },
        raise: {
          header: "What raises my points?",
          content: raisePoints,
        },
      },
    },
    faq: {
      heading: "Common Questions about Classification",
      backLink: "Back to My Classification",
      aboutPoints: {
        heading: "About your points",
        questions: {
          howCalculated: {
            header: "Where do my points come from?",
            content: `Your points come from a scoresheet. Points are added up based on:

- The offense you are here for now
- Your past record
- Your escape history
- Your tickets (disciplinary infractions)
- Gang affiliation
- Your age
- Major Programs you have finished (Reclassification only)

Each part is worth a set number of points, and they are added together to give you your total.

Most people have points even if they have never had a ticket. That is because your charges, your past record, and your age count too.

Your Internal Risk points use a different scoresheet. It looks at the same kinds of things: your charges, your past record, your escape history, your tickets, gang affiliation, and your age. Major Programs do not lower your Internal Risk points.

This app shows your point totals. It cannot show how many points came from each part.

These are listed in ADCRR Department Order 801, Inmate Classification, section 3.1. You can find DO 801 in the FYI app, under the Department Orders section.`,
          },
          twoNumbersDifference: {
            header: "Why do I have two scores?",
            content: `You have two separate scores. Each one has its own points and its own level. **Custody** (sometimes called the “front number”)
decides which yards you can live on. **Internal Risk** (“back number”) decides what jobs you can get and where you are allowed to work. 
They use different scoresheets, so your two point totals are usually different. They are not added together. One is not more “real” than the other.`,
          },
          custodyLevelMeaning: {
            header: "What does my Custody Level mean for me?",
            content: `Your Custody Level is the main thing that decides which yards you can be housed at. There are four levels:

- **Minimum — 2:** Lowest risk. You may be able to work outside the secure perimeter, including on community work crews.
- **Medium — 3:** Moderate risk. You cannot work outside the secure perimeter.
- **Close — 4:** High risk. You cannot work outside the secure perimeter, and you have controlled movement inside.
- **Maximum — 5:** Highest risk. Single or double cell, controlled movement, and frequent monitoring.

Your Custody Level can also affect which release dates you are eligible for. See "Can my custody level affect my release dates?" below.

These descriptions come from ADCRR Department Order 801, section 2.3.`,
          },
          internalRiskLevelMeaning: {
            header: "What does my Internal Risk Level mean for me?",
            content: `Your Internal Risk Level decides where you are allowed to be and what work you can do.

The levels run from 1 to 5. A lower number means fewer restrictions on where you can go:

- A higher Internal Risk Level can keep you inside the building or inside the secure perimeter, even at a yard where other people work outside the gate.
- To work outside the gate, you generally need an Internal Risk Level of 2 or lower.
- In some cases staff can approve an override that allows outside-the-gate work at a 3, with limits on how far you can go. This is not possible for every offense.

Outside work depends on both of your levels. Your Custody Level has to allow it, and your Internal Risk Level has to allow it.

This app does not show if you are cleared to work outside the gate. Ask your COIII what your levels allow in your case.`,
          },
        },
      },
      pointsChange: {
        heading: "When your points change",
        questions: {
          finishedProgramNoChange: {
            header: "Why haven't my points changed?",
            content: `The points in this app are from your last classification review. They stay the same until your next review.

A review does not happen every time something changes. It happens when a change would move you to a higher or lower custody level.

So if you finished a Major Program, or went a long time without a ticket, the number here may still be the same. That does not mean it did not count.

The date at the top of the page is the last time the app checked your record. It is not the date of your last review.

If you think your points have dropped, ask your COIII to check. They can look up where your points are now and may be able to start a review.

If your points went down but not far enough to change your level, your COIII can still recommend an override to a lower level. Ask them whether that is an option for you.

If you have already finished two Major Programs, more programs will not lower your points.`,
          },
          nextReview: {
            header: "When is my next review?",
            content: `There is no set date for most people. A review happens when something changes, like a ticket, a new sentence, or finishing a program that moves your points far enough to change your level.

You may have heard that everyone is reclassified every 6 months. For most people, that is not how it works.

There are some exceptions. Your first Reclassification after Intake happens on a set timeline. If you are in Maximum custody, your reviews are on a schedule. If you are on an override, it is reviewed every 6 months. Ask your COIII if one of these applies to you. This app cannot show a review date.`,
          },
          whatCanLowerPoints: {
            header: "What can lower my points?",
            content: lowerPoints,
          },
          whatCanRaisePoints: {
            header: "What can raise my points?",
            content: raisePoints,
          },
          disciplinaryPointsExpire: {
            header: "Do points from my tickets ever go away?",
            content: `Mostly, yes. The ticket stays on your record, but it counts for fewer points as time passes. The tickets you got in the last 3 years count the most. After 3 years, they count for much less.

Your most serious ticket keeps counting for longer than the rest, and some points do not drop off completely no matter how much time passes.

This happens on its own. You do not have to ask for it. But the number in this app will not change until your next classification review.

This app cannot show the points for each ticket or the date they will drop. Ask your COIII.`,
          },
          pointsChangedSinceIntake: {
            header: "Why are my points different from when I first came in?",
            content: `When you first arrived and went through Intake, your points were scored one way. This is called your Initial Classification.

Your first Reclassification can happen after 3 months. Reclassification uses a different scoresheet, and every review after that uses the Reclassification scoresheet.

Your points can change between Initial and Reclassification even if you did nothing wrong, because the two are scored differently. The Reclassification scoresheet gives different points for the same things, like your age and your charges. Major Programs you finish only count at Reclassification. Many people see their points go up. This is normal, and it is not a punishment.

If it has been more than 3 months since Intake and you have not been reclassified, ask your COIII to look.`,
          },
          peerSupportOrTeaching: {
            header:
              "Does being a Peer Support Specialist or teaching a class lower my points?",
            content: `No, only the first two Major Programs you take count towards lowering your Classification points.

Other work and volunteering can help you in other ways, but it does not change your Classification scores.`,
          },
        },
      },
      levelYard: {
        heading: "Your level and your yard",
        questions: {
          pointsDownSameYard: {
            header:
              "My level or points went down. Why am I still on the same yard?",
            content: `A lower level or lower points does not mean you will move right away. Points are only part of the decision. A few things can hold up a move:

- Your points may not have dropped far enough to change your level.
- A rule may set the lowest level you can be at right now (see the next question, “Why can’t I go any lower than this level?”).
- There may not be an opening yet at the yard you would move to.
- An override may be in place.
- You can be housed at a yard that is a higher level than your Custody Level.

Moving also takes time after a review is finished. A review goes from your COIII to the Deputy Warden, and then to Central Office. After that, Central Office has to find you a bed and put you on movement.

You can find more information about this in ADCRR Department Order 801, Inmate Classification, section 4.2. You can find DO 801 in the FYI app, under the Department Orders section.

This app cannot tell you if or when you will move. Ask your COIII.`,
          },
          cannotGoLower: {
            header: "Why can't I go any lower than this level?",
            content: `Some rules set the lowest level you can be at, no matter how low your points get. These are called non-discretionary overrides. For example:

- If you have five or more years left to serve, you cannot go below Medium.
- If you have a life sentence, you cannot go below Close custody during the first 5 years of your incarceration. After that, you cannot go below Medium.
- If you have a felony hold or detainer, you cannot go below Medium.

Some offenses also set a lowest Internal Risk Level. In some cases staff can approve an override that still allows outside-the-gate work, but this is not possible for every offense.

These rules are not about your behavior, and time without a ticket will not change them.

You can read the full list in ADCRR Department Order 801, sections 3.2 and 7.2. You can find DO 801 in the FYI app, under the Department Orders section.

Ask your COIII whether one of these applies to you.`,
          },
          lessThanFiveYears: {
            header:
              "Does having less than five years left until release mean I automatically go to Minimum?",
            content: `No. Having less than five years left removes one rule that was holding you at Medium or above. It does not by itself move you to Minimum — whether you can move to Minimum depends mainly on your points.`,
          },
          whatIsOverride: {
            header: "What is an override?",
            content: `An override is when staff place you at a different level than your points alone would give you. It can go either way — to a higher or lower level.

- An override can hold you at a higher level — for example, because of something in your record or your recent behavior.
- An override can also place you at a lower level. If your points dropped but not far enough to change your level, your COIII can recommend an override. Central Office makes the final decision.

If you want to read how overrides work, see ADCRR Department Order 801, sections 5.0 and 8.0. You can find DO 801 in the FYI app, under the Department Orders section.`,
          },
          custodyLevelAffectsDates: {
            header: "Can my custody level affect my release dates?",
            content: `Yes. Some release types have a custody level requirement.

If you are at Close or Maximum custody, you are not eligible for a Community Supervision Begin Date (CSBD) or Temporary Release (TR). You also have to be in Minimum or Medium custody to qualify for [Standard Transition Release]({{stpLinkUrl}}) or [Drug Transition Release]({{dtpLinkUrl}}).

If your custody level changes, the release types you are eligible for can change too.

You can see which release types you currently qualify for on the Opportunities home screen. You can also read more about the rules to qualify for different release types [here]({{datesFAQUrl}}).`,
          },
        },
      },
      other: {
        heading: "Other questions",
        questions: {
          classificationVsPhase: {
            header: `Is my Classification the same as my Phase?`,
            content: `No. Your Phase is part of the Earned Incentive Program. It is separate from Classification. Your Phase does not change your points, and your points do not set your Phase. This page does not show your Phase.

ADCRR Department Order 809, Earned Incentive Program, has more information about Phases. You can find DO 809 in the FYI app, under the Department Orders section.`,
          },
          doesntLookRight: {
            header: "This doesn't look right. What should I do?",
            content: `The numbers in this app come from your official ADCRR record. They are the same numbers your COIII sees.

If a staff member told you a different number, it may be from before your last review.

Talk to your COIII first. They can pull up your file and go over it with you. 

This app cannot change your points, start a review, or send a message to staff.
`,
          },
        },
      },
    },
  },
  tprEligibility: {
    footerLink: "My Transition Program release date",
    page: {
      backLink: "Back to my dates",
      learnMoreLink: {
        TPR: "Learn more about STP",
        DTP: "Learn more about DTP",
      },
      programName: {
        TPR: "Standard Transition Program",
        DTP: "Drug Transition Program",
      },
      programAbbreviated: {
        TPR: "STP",
        DTP: "DTP",
      },
      approved: {
        prefaceUpcoming: {
          TPR: `# What to focus on before your Standard Transition Program release date of {{releaseDate, formatFullDate}}**

**Great work!** Time Comp confirmed you've met the criteria for earlier release through the Standard Transition Program. **Your date is approved.** One step left: your home plan.
`,
          DTP: `# What to focus on before your Drug Transition Program release date of {{releaseDate, formatFullDate}}**

**Great work!** Time Comp confirmed you've met the criteria for earlier release through the Drug Transition Program. **Your date is approved.** One step left: your home plan.
`,
          nextStep: `Here’s what to keep in mind between now and then:

## Be careful: these things can still affect your date

- Disciplinary incidents between now and your release date can put the date at risk.
- Being removed from a major program can affect your eligibility.
- You must stay at Medium or Minimum custody.

## Your next step

- **Get your home plan approved — you won’t be released until it is.**
    - The sooner, the better! Starting to work on this ASAP is essential to receiving up to 90 days.
    - **Already approved?** This app can’t show updates about your home plan approval. If your COIII told you it’s approved, you’re set. If you’re not sure, check with your COIII.`,
        },
        prefacePast: {
          TPR: `# What to focus on before your Standard Transition Program release**

**Great work!** Time Comp confirmed you've met the criteria for earlier release through the Standard Transition Program. **Your date is approved.**
`,
          DTP: `# What to focus on before your Drug Transition Program release**

**Great work!** Time Comp confirmed you've met the criteria for earlier release through the Drug Transition Program. **Your date is approved.**
`,
          nextStep: `<Callout>**If this date has passed, that usually means one last step needs to be finished before you can leave.** Most often, it’s an **approved home plan**. A pending disciplinary ticket can also hold up your release until it has a decision. There can be other reasons, too.

**What to do:** If you have not already spoken with them about this, ask your COIII about your Transition date. They can tell you what you still need to do, what you may be waiting on, or contact Time Comp.</Callout>

## Be careful: these things can still affect your date

- Disciplinary incidents between now and your release date can put the date at risk.
- Being removed from a major program can affect your eligibility.
- You must stay at Medium or Minimum custody.

## Your next step

- **Get your home plan approved — you won’t be released until it is.**
- **Already approved?** This app can’t show updates about your home plan approval. If your COIII told you it’s approved, ask them what else you’re waiting on. If you’re not sure, check with your COIII.`,
        },
        metCriteriaHeader:
          "## Criteria Time Comp confirmed ({{numMetCriteria}})",
        postscript: `## Something look wrong? 

The list of criteria above is based on information in the ADCRR computer system from {{lastUpdatedDate, formatFullDate}}. It can take a few days to update here. If somthing looks wrong, wait a few days first. If it still doesn't change, ask your COIII. They can check your record.`,
      },
      tentative: {
        whereYouStand: {
          TPR: {
            heading:
              "# Where you stand on the Standard Transition Program criteria",
            pastAndSomeCriteriaUnmet:
              "The lists below show **what you still need to do** and **what criteria you’ve already met** to qualify for release through the Standard Transition Program.  You may still be able to go home sooner than your next release date.",
            upcomingAndSomeCriteriaUnmet:
              "The lists below show what you still need to do and what criteria you’ve already met to qualify for release through the Standard Transition Program. If you meet all the criteria, the earliest you could go home is {{releaseDate, formatFullDate}} ({{distanceFromToday}}). This date is **tentative**, not approved yet.",
            upcomingAndAllCriteriaMet:
              "**Great work! You meet all the criteria to qualify.** The earliest you could go home through the Standard Transition Program is {{releaseDate, formatFullDate}} ({{distanceFromToday}}). But be careful: this date is still **tentative**, not guaranteed. Keep meeting every criterion below until Time Comp reviews your case. For example, a new major disciplinary could cost you this date.",
          },
          DTP: {
            heading:
              "# Where you stand on the Drug Transition Program criteria",
            pastAndSomeCriteriaUnmet:
              "The lists below show **what you still need to do** and **what criteria you’ve already met** to qualify for release through the Drug Transition Program.  You may still be able to go home sooner than your next release date.",
            upcomingAndSomeCriteriaUnmet:
              "The lists below show what you still need to do and what criteria you’ve already met to qualify for release through the Drug Transition Program. If you meet all the criteria, the earliest you could go home is {{releaseDate, formatFullDate}} ({{distanceFromToday}}). This date is **tentative**, not approved yet.",
            upcomingAndAllCriteriaMet:
              "**Great work! You meet all the criteria to qualify.** The earliest you could go home through the Drug Transition Program is {{releaseDate, formatFullDate}} ({{distanceFromToday}}). But be careful: this date is still **tentative**, not guaranteed. Keep meeting every criterion below until Time Comp reviews your case. For example, a new major disciplinary could cost you this date.",
          },
        },
        upcomingDate: {
          whatHappensNext: `## What happens next
      
Your date is **tentative**. That means it is not approved yet. Time Comp will review your case around 6 months before your date. If you meet all the criteria then, your date becomes **approved**. If not, this date will be removed.`,
          homePlan: `## Later: your home plan

- **Get an approved home plan**
    - You can’t finish this yet. A home plan can only be approved in the last 6 months before release. Time Comp doesn’t need it to approve your date.
    - After your date is approved, your home plan is the main thing between you and the gate. Start thinking about where you’ll live now. Starting early helps you get your full 90 days.`,
        },
        pastDate: {
          TPR: `<Callout>**Your tentative STP date ({{releaseDate, formatFullDate}}) has passed, and Time Comp hasn’t approved it yet.** Here are the most common reasons. They may not all apply to you:

- **If you are still missing criteria:** Most often, it’s Mandatory Literacy or the signed agreement form. Once it’s done, you may still be able to go home through the Transition Program.
- **If you have a ticket that hasn’t been decided yet:** You can’t be released until there is a decision on it.
- **If you don’t qualify:** Time Comp will remove this date.

**What to do:** If you have not already spoken with them about this, ask your COIII about your Transition date. They can tell you what you still need to do, or contact Time Comp.</Callout>`,
          DTP: `<Callout>**Your tentative DTP date ({{releaseDate, formatFullDate}}) has passed, and Time Comp hasn’t approved it yet.** Here are the most common reasons. They may not all apply to you:

- **If you haven’t finished Mandatory Literacy:** This is the most common reason. If you’re enrolled, the earliest you could go home through DTP is up to 90 days before your Sentence Expiration Date (SED). If you’re not enrolled, enroll now. You must be enrolled to qualify.
- **If you have a ticket that hasn’t been decided yet:** You can’t be released until there is a decision on it.
- **If something else is missing:** For example, the signed agreement form.
- **If you don’t qualify:** Some things can keep you from getting DTP. Examples are a drug conviction for more than possession (like selling, transporting, or making drugs), an assault or domestic violence conviction, or certain tickets. If so, this date could be removed.

**What to do:** If you have not already spoken with them about this, ask your COIII about your Transition date. They can tell you what you still need to do, or contact Time Comp.</Callout>
`,
          homePlan: `## Also needed: your home plan

- **Get an approved home plan.**
    - Time Comp doesn’t need your home plan to approve your date, but you can’t be released without one.
    - If you haven’t started one, talk to your COIII now.
          `,
        },
        unmetCriteriaHeader: "## Still to do",
        metCriteriaHeader:
          "## Criteria you've already met ({{numMetCriteria}})",
        postscript: `## Something look wrong? 

The information on this page came from the ADCRR computer system on {{lastUpdatedDate, formatFullDate}}. It can take a few days to update here. If something looks wrong, wait a few days first. If it still doesn't change, ask your COIII. They can check your record.`,
      },
    },

    unmetCriteria: {
      SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM: {
        label: "Sign the Transition Program agreement form",
        description: `Talk to your COIII to sign it.

    - **Already signed?** Our records sometimes miss signed forms. Tell your COIII so they can fix your record.`,
      },
      US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_TPR: {
        label: "Complete the Mandatory Literacy requirement",
        description:
          "Unless you have an exemption. Ask your COIII or Education staff how to sign up.",
      },
      US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_DTP: {
        label: "Enroll in Mandatory Literacy",
        description:
          "You need to be enrolled to qualify. To be released on your earliest possible date, you’ll also need to complete it. Ask your COIII or Education staff how to sign up.",
      },
      CUSTODY_LEVEL_IS_MINIMUM_OR_MEDIUM: {
        label: "Be classified as Medium or Minimum custody",
        description: `See [the Classification page]({{classificationLink}}) in this app to view your current points and levels, and to learn how Classification works.`,
      },
      US_AZ_NO_MAJOR_NONVIOLENT_INCARCERATION_VIOLATION_WITHIN_6_MONTHS_OF_CSBD:
        {
          label:
            "Have no Major Class A or B violations for 6 months, and no ineligible major disciplinary violations during your current incarceration",
          description:
            "Stay disciplinary-free in order to qualify. See Department Order 1002, Attachment A for a list of the disciplinary violations that make you ineligible for Transition Program Release.",
        },
      US_AZ_NO_ACTIVE_FELONY_DETAINERS: {
        label: "Resolve your felony hold, detainer, or warrant",
        description:
          "Our records show at least one. Ask your COIII what it is and what you can do about it.",
      },
      US_AZ_TPR_DATE_AT_LEAST_24_MONTHS_SINCE_LAST_CSED: {
        label: "Wait until it has been 24 months since your last CSED",
        description:
          "You cannot qualify for Transition Release until it has been that long.",
      },
      NO_PROGRAM_REFUSALS_REMOVALS: {
        label:
          "You cannot have refused or been removed from a major program for poor behavior within the last 18 months, unless you later successfully reenrolled and completed it",
      },
      NO_DISQUALIFYING_SEX_OFFENSES: {
        label:
          "You can’t have any past arrests, convictions, or requirements to register for sex offenses",
      },
      NO_DISQUALIFYING_DCAC: {
        label:
          "You can’t have a history of Dangerous Crimes Against Children (A.R.S. §13-705)",
      },
      NO_ICE_DETAINER: {
        label:
          "You must be a US Citizen or a legal permanent resident without an ICE detainer.",
      },
      NO_RESTITUTION_OWED: {
        label: "You must be up to date with any restitution payments",
      },
    },
    genericUnmetCriteriaDescription:
      "Our records show you may not meet this. Talk to your COIII.",
    metCriteria: {
      SIGNED_RELEASE_PROGRAM_AGREEMENT_FORM: {
        label: "Transition Program agreement form signed",
      },
      US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_TPR: {
        label: "Mandatory Literacy requirement met, or you have an exemption",
      },
      US_AZ_ENROLLED_IN_OR_MEETS_MANDATORY_LITERACY_DTP: {
        label:
          "Enrolled in, completed, or have an exemption from Mandatory Literacy",
      },
      CUSTODY_LEVEL_IS_MINIMUM_OR_MEDIUM: {
        label:
          "Classified as Medium or Minimum custody. Stay at Medium or Minimum to keep your date.",
      },
      US_AZ_NO_MAJOR_NONVIOLENT_INCARCERATION_VIOLATION_WITHIN_6_MONTHS_OF_CSBD:
        {
          label:
            "No Major Class A or B violations in the last 6 months, and no ineligible Major disciplinary violations during this incarceration. Be careful! A new ticket could make you lose your Transition Release, even if you have already been approved.",
        },
      NO_PROGRAM_REFUSALS_REMOVALS: {
        label:
          "No refusals or removals from a major program in the last 18 months",
      },
      US_AZ_NO_ACTIVE_FELONY_DETAINERS: {
        label: "No felony holds, detainers, or warrants",
      },
      US_AZ_TPR_DATE_AT_LEAST_24_MONTHS_SINCE_LAST_CSED: {
        label:
          "If you participated in the Transition Program before, it has been at least 24 months since the CSED from that incarceration",
      },
      NO_DISQUALIFYING_SEX_OFFENSES: {
        label:
          "No past arrests, convictions, or registration requirements for sex offenses",
      },
      NO_DISQUALIFYING_DCAC: {
        label:
          "No history of Dangerous Crimes Against Children (A.R.S. §13-705)",
      },
      NO_ICE_DETAINER: {
        label: "US Citizen or legal permanent resident, with no ICE detainer",
      },
      NO_RESTITUTION_OWED: {
        label: "Up to date with any restitution payments",
      },
    },
  },
};

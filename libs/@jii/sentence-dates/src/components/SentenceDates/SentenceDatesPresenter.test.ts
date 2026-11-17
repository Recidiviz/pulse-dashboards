// Recidiviz - a data platform for criminal justice reform
// Copyright (C) 2026 Recidiviz, Inc.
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

import { TFunction } from "i18next";

import type { ResidentsStore, SegmentClient } from "~@jii/data";

import { SentenceDatesData } from "../../data/types";
import {
  copyFixtureEnglishWithCustomHeading,
  copyFixtureSpanish,
  prepareUsOzTranslations,
} from "../../fixtures/copy";
import { getSentenceDatesFixtureData } from "../../fixtures/data";
import { SentenceDatesPresenter } from "./SentenceDatesPresenter";
import { StateCodeWithSentenceDates } from "./types";

describe("SentenceDatesPresenter", () => {
  let i18n: ReturnType<typeof prepareUsOzTranslations>;
  let t: TFunction<[StateCodeWithSentenceDates, "common"]>;
  let sentenceDatesFixture: SentenceDatesData;

  beforeEach(() => {
    // we want a fresh instance for each test, since some of them will mutate it
    i18n = prepareUsOzTranslations();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 3, 15));
    // dates in this fixture are relative to system time,
    // so it should be created after the clock is mocked
    sentenceDatesFixture = getSentenceDatesFixtureData();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  describe("copy", () => {
    beforeEach(async () => {
      // The common namespace is loaded lazily via the async backend; explicitly
      // pull it for both languages so translations resolve synchronously in tests.
      // In the real app the useTranslation hook manages this with promises and Suspense
      await i18n.reloadResources(["en", "es"], ["common"]);
    });

    describe("English", () => {
      beforeEach(() => {
        t = i18n.getFixedT("en", ["US_OZ", "common"]);
      });

      it("returns the correct copy", () => {
        const presenter = new SentenceDatesPresenter(sentenceDatesFixture, t);

        expect(presenter.sectionHeadingText).toMatchInlineSnapshot(
          `"Important dates"`,
        );
      });

      it("can override values from the common translation resource", () => {
        i18n.addResourceBundle(
          "en",
          "US_OZ",
          copyFixtureEnglishWithCustomHeading,
        );

        const presenter = new SentenceDatesPresenter(sentenceDatesFixture, t);

        expect(presenter.sectionHeadingText).toBe(
          copyFixtureEnglishWithCustomHeading.sentenceDates.general?.heading,
        );
      });

      it("reads dates, heading, and toggle copy from copyKey", () => {
        i18n.addResourceBundle("en", "US_OZ", {
          scheduledCourtDates: {
            dates: { court_date: { label: "Court date" } },
            general: {
              heading: "Court dates",
              hiddenMessage: "Court dates are hidden",
            },
            toggle: { hideLabel: "Hide court", showLabel: "Show court" },
          },
        });

        const presenter = new SentenceDatesPresenter(
          { dates: [{ id: "court_date", date: new Date(2026, 4, 1) }] },
          t,
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          "scheduledCourtDates",
        );

        expect(presenter.sectionHeadingText).toBe("Court dates");
        expect(presenter.hiddenMessageText).toBe("Court dates are hidden");
        expect(presenter.hideToggleText).toBe("Hide court");
        expect(presenter.showToggleText).toBe("Show court");
        expect(presenter.datePresenters.map((dp) => dp.cardLabelText)).toEqual([
          "Court date",
        ]);
      });
    });

    describe("Spanish", () => {
      beforeEach(() => {
        t = i18n.getFixedT("es", ["US_OZ", "common"]);
      });

      it("returns the correct copy", () => {
        const presenter = new SentenceDatesPresenter(sentenceDatesFixture, t);

        expect(presenter.sectionHeadingText).toMatchInlineSnapshot(
          `"Fechas importantes"`,
        );
      });
    });
  });

  describe("data validation", () => {
    beforeEach(() => {
      t = i18n.getFixedT("en", ["US_OZ", "common"]);
    });

    it("returns a date presenter for each valid date in order", () => {
      const presenter = new SentenceDatesPresenter(sentenceDatesFixture, t);

      expect(presenter.datePresenters.map((dp) => dp.id)).toEqual(
        sentenceDatesFixture.dates.map((d) => d.id),
      );
    });

    it("returns all dates unchanged when fixture data matches copy", () => {
      const {
        data: { dates },
      } = new SentenceDatesPresenter(sentenceDatesFixture, t);

      expect(dates).toEqual(sentenceDatesFixture.dates);
    });

    it("throws if a date in the copy is missing from the data", () => {
      expect(
        () =>
          new SentenceDatesPresenter(
            { dates: sentenceDatesFixture.dates.slice(1) },
            t,
          ),
      ).toThrow(
        "Expected sentence dates are missing from data: parole_eligibility_date",
      );
    });

    it("filters out dates that have no corresponding copy", () => {
      const {
        data: { dates },
      } = new SentenceDatesPresenter(
        {
          dates: [
            ...sentenceDatesFixture.dates,
            { id: "unknown_date", date: new Date("2030-01-01") },
          ],
        },
        t,
      );

      expect(dates).toEqual(sentenceDatesFixture.dates);
    });

    it("does not filter out a date if only the Spanish translation is missing", () => {
      const { max_discharge_date, ...datesWithoutMaxDischarge } =
        copyFixtureSpanish.sentenceDates.dates;

      // sanity check since the object keys are weakly typed
      expect(max_discharge_date).toBeDefined();

      i18n = prepareUsOzTranslations({
        spanishCopy: {
          sentenceDates: {
            ...copyFixtureSpanish.sentenceDates,
            dates: datesWithoutMaxDischarge,
          },
        },
      });
      t = i18n.getFixedT("en", ["US_OZ", "common"]);

      const {
        data: { dates },
      } = new SentenceDatesPresenter(sentenceDatesFixture, t);

      expect(dates).toEqual(sentenceDatesFixture.dates);
    });
  });

  describe("show/hide setting", () => {
    const trackSentenceDatesToggled = vi.fn();
    const setHideSentenceDates = vi.fn();

    function presenterWithSetting(hideSentenceDates?: boolean) {
      return new SentenceDatesPresenter(
        sentenceDatesFixture,
        i18n.getFixedT("en", ["US_OZ", "common"]),
        undefined,
        {
          userProperties: { hideSentenceDates },
          setHideSentenceDates,
        } as unknown as ResidentsStore,
        { trackSentenceDatesToggled } as unknown as SegmentClient,
      );
    }

    beforeEach(() => {
      vi.clearAllMocks();
    });

    it("returns the saved value as hidden", () => {
      const presenter = presenterWithSetting(true);
      expect(presenter.hidden).toEqual(true);
    });

    it("saves and tracks the new value when setHidden is called", () => {
      presenterWithSetting(true).setHidden(false);
      expect(setHideSentenceDates).toHaveBeenCalledWith(false);
      expect(trackSentenceDatesToggled).toHaveBeenCalledWith({
        hidden: false,
        section: "sentenceDates",
      });
    });

    it("tracks the copy key as the section", () => {
      new SentenceDatesPresenter(
        sentenceDatesFixture,
        i18n.getFixedT("en", ["US_OZ", "common"]),
        undefined,
        {
          userProperties: { hideSentenceDates: true },
          setHideSentenceDates,
        } as unknown as ResidentsStore,
        { trackSentenceDatesToggled } as unknown as SegmentClient,
        undefined,
        sentenceDatesFixture.dates.map(({ id }) => ({ id, label: id })),
        "scheduledCourtDates",
      ).setHidden(false);
      expect(trackSentenceDatesToggled).toHaveBeenCalledWith({
        hidden: false,
        section: "scheduledCourtDates",
      });
    });

    describe("with session hidden state", () => {
      const setSessionHidden = vi.fn();

      function presenterWithSessionState(sessionHidden: boolean) {
        return new SentenceDatesPresenter(
          sentenceDatesFixture,
          i18n.getFixedT("en", ["US_OZ", "common"]),
          undefined,
          {
            userProperties: { hideSentenceDates: false },
            setHideSentenceDates,
          } as unknown as ResidentsStore,
          { trackSentenceDatesToggled } as unknown as SegmentClient,
          { hidden: sessionHidden, setHidden: setSessionHidden },
        );
      }

      it("uses the session value instead of the saved value", () => {
        expect(presenterWithSessionState(true).hidden).toEqual(true);
      });

      it("updates the session value and tracks, without saving", () => {
        presenterWithSessionState(true).setHidden(false);
        expect(setSessionHidden).toHaveBeenCalledWith(false);
        expect(trackSentenceDatesToggled).toHaveBeenCalledWith({
          hidden: false,
          section: "sentenceDates",
        });
        expect(setHideSentenceDates).not.toHaveBeenCalled();
      });
    });
  });
});

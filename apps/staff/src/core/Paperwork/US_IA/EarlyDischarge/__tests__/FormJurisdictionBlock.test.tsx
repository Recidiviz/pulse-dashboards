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

import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { axe } from "jest-axe";
import { Mock } from "vitest";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import { palette } from "~design-system";

import { useRootStore } from "../../../../../components/StoreProvider";
import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { UsIaEarlyDischargeJurisdictionStatus } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { OpportunityFormProvider } from "../../../OpportunityFormContext";
import { REACTIVE_INPUT_UPDATE_DELAY } from "../../../utils";
import { FormJurisdictionBlock } from "../FormJurisdictionBlock";
import { narrativeFieldId } from "../utils";

vi.mock("../../../../../components/StoreProvider");

function charge(causeNumber: string): UsIaEarlyDischargeCharge {
  return {
    jurisdiction: "BLACK HAWK",
    causeNumber,
    description: "THEFT IN THE THIRD DEGREE",
    counts: 1,
    chargeExternalId: causeNumber,
    crimeCdOffenseType: "",
    classificationTypeRawText: "Aggravated Misdemeanor",
    statute: "",
    tdd: "",
    sdd: "",
  };
}

function renderBlock(
  charges: UsIaEarlyDischargeCharge[],
  formData: Record<string, string> = {},
  {
    submitAttempted,
    jurisdictionStatus = { status: "ELIGIBLE" },
  }: {
    submitAttempted?: boolean;
    jurisdictionStatus?: UsIaEarlyDischargeJurisdictionStatus;
  } = {},
) {
  (useRootStore as Mock).mockReturnValue({
    userStore: { userFullName: undefined, userFullNameFromAdminPanel: "" },
    workflowsStore: { user: undefined },
  });
  const form = {
    formData,
    formIsDownloading: false,
    formIsReverting: false,
    updateDraftData: vi.fn(),
    getCurrentUserFromFormRecord: () => undefined,
    opportunity: {
      jurisdictionStatus: vi.fn().mockReturnValue(jurisdictionStatus),
    },
  } as unknown as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormJurisdictionBlock
        jurisdiction="BLACK HAWK"
        charges={charges}
        submitAttempted={submitAttempted}
      />
    </OpportunityFormProvider>,
  );
  return form;
}

describe("FormJurisdictionBlock", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe("submission status", () => {
    const AUG_31 = new Date(2026, 7, 31);

    function renderWithStatus(status: UsIaEarlyDischargeJurisdictionStatus) {
      renderBlock([charge("FECR002891")], {}, { jurisdictionStatus: status });
    }

    it("reads the status of its own jurisdiction", () => {
      const form = renderBlock([charge("FECR002891")]);

      expect(form.opportunity.jurisdictionStatus).toHaveBeenCalledWith(
        "BLACK HAWK",
      );
    });

    it.each([
      ["ELIGIBLE", palette.pine4],
      ["FAILURE", palette.signal.error],
      ["IN_PROGRESS", palette.signal.notification],
    ] as const)("colors the header dot for %s", (status, color) => {
      renderWithStatus({ status });

      const heading = screen.getByRole("heading", { level: 3 });
      expect(heading.previousElementSibling).toHaveStyle({
        backgroundColor: color,
      });
    });

    it("shows no status for an eligible jurisdiction", () => {
      renderWithStatus({ status: "ELIGIBLE" });

      expect(screen.queryByTestId("jurisdiction-status")).toBeNull();
    });

    it.each([
      [
        "SUPERVISOR_REVIEW",
        "Supervisor approval in progress",
        "Sent to your supervisor on Aug 31, 2026",
      ],
      [
        "REVISIONS_REQUESTED",
        "Revisions requested",
        "Sent back by your supervisor on Aug 31, 2026",
      ],
      [
        "IN_PROGRESS",
        "Submitted to ICON — pending",
        "Sent to ICON Aug 31, 2026",
      ],
      ["SUCCESS", "Submitted to ICON", "Accepted by ICON Aug 31, 2026"],
      ["FAILURE", "Submission failed", "Failed Aug 31, 2026"],
    ] as const)(
      "shows %s with its pill and dated line",
      (status, pill, line) => {
        renderWithStatus({ status, date: AUG_31 });

        const statusArea = screen.getByTestId("jurisdiction-status");
        expect(within(statusArea).getByText(pill)).toBeInTheDocument();
        expect(within(statusArea).getByText(line)).toBeInTheDocument();
      },
    );

    it("a failed block shows the ICON warning and error", () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(
        screen.getByText(
          "ICON didn't accept this report. Enter it in ICON by hand.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText("ATG: offender record locked"),
      ).toBeInTheDocument();
      expect(screen.getByText("ICON error:")).toBeInTheDocument();
    });

    it("keeps ICON's error out of FullStory and passes axe", async () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(
        screen.getByText("ATG: offender record locked").closest(".fs-exclude"),
      ).not.toBeNull();
      expect(await axe(document.body)).toHaveNoViolations();
    });

    it("a failure with no message leaves out the ICON error line", () => {
      renderWithStatus({ status: "FAILURE", date: AUG_31 });

      expect(
        screen.getByText(
          "ICON didn't accept this report. Enter it in ICON by hand.",
        ),
      ).toBeInTheDocument();
      expect(screen.queryByText("ICON error:")).toBeNull();
    });

    it("a sent-back block with no date leaves out the date", () => {
      renderWithStatus({ status: "REVISIONS_REQUESTED" });

      expect(
        screen.getByText("Sent back by your supervisor"),
      ).toBeInTheDocument();
    });

    it("an unknown status shows Unknown status", () => {
      renderWithStatus({ status: "UNKNOWN" });

      expect(
        within(screen.getByTestId("jurisdiction-status")).getByText(
          "Unknown status",
        ),
      ).toBeInTheDocument();
    });

    it("status details don't print", () => {
      renderWithStatus({
        status: "FAILURE",
        date: AUG_31,
        errorMessage: "ATG: offender record locked",
      });

      expect(screen.getByTestId("jurisdiction-status")).toHaveStyleRule(
        "display",
        "none",
        { media: "print" },
      );
    });
  });

  it("labels a one-charge jurisdiction with the charge's meta line", () => {
    renderBlock([charge("FECR002891")]);

    expect(
      screen.getByText("BLACK HAWK · FECR002891 · Count 1"),
    ).toBeInTheDocument();
  });

  it("labels a several-charge jurisdiction with its charge count", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(screen.getByText("BLACK HAWK · 2 charges")).toBeInTheDocument();
  });

  it("makes the header a heading, so screen readers can jump between blocks", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(
      screen.getByRole("heading", { level: 3, name: "BLACK HAWK · 2 charges" }),
    ).toBeInTheDocument();
  });

  it("names its region after the header, so the narrative has context", () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    const region = screen.getByRole("region", {
      name: "BLACK HAWK · 2 charges",
    });
    expect(within(region).getByRole("textbox")).toBeInTheDocument();
  });

  it("scrolls the charge table sideways instead of cutting off columns", () => {
    renderBlock([charge("FECR002891")]);

    const scroller = screen.getByRole("group", { name: "BLACK HAWK charges" });
    expect(within(scroller).getByRole("table")).toBeInTheDocument();
    expect(scroller).toHaveStyle({ overflowX: "auto" });
    expect(scroller).toHaveAttribute("tabindex", "0");
  });

  describe("TDD/SDD column", () => {
    function tddSddCell() {
      const headers = screen.getAllByRole("columnheader");
      const column = headers.findIndex((h) => h.textContent === "TDD/SDD");
      expect(column).not.toBe(-1);
      return screen.getAllByRole("cell")[column];
    }

    it("shows the charge's TDD when it has one", () => {
      renderBlock([
        { ...charge("FECR002891"), tdd: "2026-05-05", sdd: "2026-08-08" },
      ]);

      expect(tddSddCell()).toHaveTextContent("May 5, 2026");
    });

    it("falls back to the SDD when the TDD is empty", () => {
      renderBlock([{ ...charge("FECR002891"), sdd: "2026-08-08" }]);

      expect(tddSddCell()).toHaveTextContent("Aug 8, 2026");
    });

    it("shows a dash when both are empty", () => {
      renderBlock([charge("FECR002891")]);

      expect(tddSddCell()).toHaveTextContent("—");
    });
  });

  it("prints the narrative as plain text, so none of it is cut off", () => {
    renderBlock([charge("FECR002891")], {
      "narrative-BLACK HAWK": "Paid restitution in full.",
    });

    const printed = screen.getByText("Paid restitution in full.", {
      selector: "p",
    });
    expect(printed.parentElement).toHaveStyleRule("display", "none");
    expect(printed.parentElement).toHaveStyleRule("display", "block", {
      media: "print",
    });
    expect(printed.closest(".fs-exclude")).not.toBeNull();
    expect(
      screen.getByRole("textbox").closest(".CharacterCountTextField"),
    ).toHaveStyleRule("display", "none", { media: "print" });
  });

  it("lets a long charge table run onto the next printed page", () => {
    renderBlock([charge("FECR002891")]);

    const scroller = screen.getByRole("group", { name: "BLACK HAWK charges" });
    expect(scroller).toHaveStyleRule("overflow", "visible", { media: "print" });
    expect(
      screen.getByRole("region", { name: "BLACK HAWK · FECR002891 · Count 1" }),
    ).toHaveStyleRule("overflow", "visible", { media: "print" });
  });

  it("prints a dash for an empty narrative, like the other blank fields", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByText("—", { selector: "p" })).toBeInTheDocument();
  });

  it("leaves the status dot off the printout", () => {
    renderBlock([charge("FECR002891")]);

    expect(
      screen.getByRole("heading", { level: 3 }).previousElementSibling,
    ).toHaveStyleRule("display", "none", { media: "print" });
  });

  it("leaves the Auto-filled badge off the printout", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByText("Auto-filled").parentElement).toHaveStyleRule(
      "display",
      "none",
      { media: "print" },
    );
  });

  it("has no detectable accessibility violations", async () => {
    renderBlock([charge("FECR002891"), charge("FECR004417")]);

    expect(await axe(document.body)).toHaveNoViolations();
  });

  it("excludes the narrative from session recordings", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByRole("textbox").closest(".fs-exclude")).not.toBeNull();
  });

  it("saves the narrative to a draft field named for the jurisdiction", () => {
    vi.useFakeTimers();
    const form = renderBlock([charge("FECR002891")]);

    fireEvent.change(screen.getByRole("textbox"), {
      target: { value: "Paid restitution in full." },
    });
    act(() => {
      vi.advanceTimersByTime(REACTIVE_INPUT_UPDATE_DELAY);
    });

    expect(form.updateDraftData).toHaveBeenCalledWith(
      "narrative-BLACK HAWK",
      "Paid restitution in full.",
    );
  });

  it("shows a one-character narrative's count as valid, since only an empty one blocks Submit", () => {
    renderBlock([charge("FECR002891")], { "narrative-BLACK HAWK": "A" });

    expect(screen.getByText("1", { selector: "label span" })).toHaveStyle({
      color: palette.slate85,
    });
  });

  it("gives the narrative the id Submit uses to focus it", () => {
    renderBlock([charge("FECR002891")]);

    expect(screen.getByRole("textbox")).toHaveAttribute(
      "id",
      narrativeFieldId("BLACK HAWK"),
    );
  });

  describe("narrative error", () => {
    const ERROR = "Narrative required for BLACK HAWK";

    it("asks for the narrative once Submit is pressed with none written", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR);
      const narrative = screen.getByRole("textbox");
      expect(narrative).toHaveAttribute("aria-invalid", "true");
      expect(narrative).toHaveAccessibleDescription(ERROR);
    });

    it("counts a narrative of only spaces as missing", () => {
      renderBlock(
        [charge("FECR002891")],
        { "narrative-BLACK HAWK": "   " },
        { submitAttempted: true },
      );

      expect(screen.getByRole("alert")).toHaveTextContent(ERROR);
    });

    it("waits for Submit before asking", () => {
      renderBlock([charge("FECR002891")]);

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("textbox")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("clears as soon as the officer types, before the text is saved", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      fireEvent.change(screen.getByRole("textbox"), {
        target: { value: "P" },
      });

      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(screen.getByRole("textbox")).not.toHaveAttribute(
        "aria-invalid",
        "true",
      );
    });

    it("stays off the printed report", () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(screen.getByRole("alert")).toHaveStyleRule("display", "none", {
        media: "print",
      });
    });

    it("has no detectable accessibility violations while shown", async () => {
      renderBlock([charge("FECR002891")], {}, { submitAttempted: true });

      expect(await axe(document.body)).toHaveNoViolations();
    });
  });
});

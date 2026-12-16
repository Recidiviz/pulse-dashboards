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

import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Timestamp } from "firebase/firestore";

import { UsIaEarlyDischargeCharge } from "~datatypes";
import { palette } from "~design-system";

import { UsIaEarlyDischargeForm } from "../../../../../WorkflowsStore/Opportunity/Forms/UsIaEarlyDischargeForm";
import { UsIaEarlyDischargeOpportunity } from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity";
import {
  UsIaEarlyDischargeChargeStatus,
  UsIaEarlyDischargeOpportunityUpdate,
} from "../../../../../WorkflowsStore/Opportunity/UsIa/UsIaEarlyDischargeOpportunity/types";
import { OpportunityFormProvider } from "../../../OpportunityFormContext";
import { FormChargesStep } from "../FormChargesStep";
import { CHARGES_STEP_ID } from "../utils";

function charge(
  jurisdiction: string,
  causeNumber: string,
  description: string,
): UsIaEarlyDischargeCharge {
  return {
    jurisdiction,
    causeNumber,
    description,
    counts: 1,
    chargeExternalId: causeNumber,
    crimeCdOffenseType: "",
    classificationTypeRawText: "",
    statute: "",
    tdd: "",
    sdd: "",
  };
}

function renderStep(
  charges: UsIaEarlyDischargeCharge[],
  deselectedIds: string[] = [],
  emptySelectionAction?: "submit" | "print",
) {
  const chargesByJurisdiction = new Map<string, UsIaEarlyDischargeCharge[]>();
  charges.forEach((charge) =>
    chargesByJurisdiction.set(charge.jurisdiction, [
      ...(chargesByJurisdiction.get(charge.jurisdiction) ?? []),
      charge,
    ]),
  );
  const isChargeSelected = (id: string) => !deselectedIds.includes(id);
  const selectedChargesByJurisdiction = new Map(
    [...chargesByJurisdiction]
      .map(
        ([jurisdiction, jurisdictionCharges]) =>
          [
            jurisdiction,
            jurisdictionCharges.filter((charge) =>
              isChargeSelected(charge.chargeExternalId),
            ),
          ] as const,
      )
      .filter(([, jurisdictionCharges]) => jurisdictionCharges.length > 0),
  );
  const form = {
    opportunity: { chargesByJurisdiction },
    isChargeSelected,
    isChargeLocked: () => false,
    hasSelectableCharges: true,
    setChargesSelected: vi.fn(),
    selectedChargesByJurisdiction,
    selectedChargeCount: [...selectedChargesByJurisdiction.values()].flat()
      .length,
  } as unknown as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormChargesStep emptySelectionAction={emptySelectionAction} />
    </OpportunityFormProvider>,
  );
  return form;
}

describe("FormChargesStep", () => {
  it("names each jurisdiction's group by its visible label when there are several jurisdictions", () => {
    renderStep([
      charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
      charge("MONROE", "FECR003", "CRIMINAL MISCHIEF"),
    ]);

    expect(
      screen.getByRole("group", { name: "POLK · 1 charge" }),
    ).toBeInTheDocument();
  });

  it("names the group by its jurisdiction when the label is hidden", () => {
    renderStep([charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE")]);

    expect(
      screen.getByRole("group", { name: "POLK charges" }),
    ).toBeInTheDocument();
  });

  it("lists charges from every jurisdiction under a label for each", () => {
    renderStep([
      charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
      charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
      charge("MONROE", "FECR003", "CRIMINAL MISCHIEF"),
    ]);

    expect(screen.getByText("POLK · 2 charges")).toBeInTheDocument();
    expect(screen.getByText("MONROE · 1 charge")).toBeInTheDocument();
    expect(screen.getByText("CRIMINAL MISCHIEF")).toBeInTheDocument();
  });

  it("omits jurisdiction labels when every charge is in one jurisdiction", () => {
    renderStep([
      charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
      charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
    ]);

    expect(screen.queryByText(/· 2 charges/)).not.toBeInTheDocument();
  });

  it("starts every charge checked and counts them", () => {
    renderStep([
      charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
      charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
    ]);

    expect(screen.getByLabelText(/THEFT IN THE THIRD DEGREE/)).toBeChecked();
    expect(screen.getByLabelText(/BURGLARY IN THE THIRD DEGREE/)).toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("2 selected");
  });

  it("shows a deselected charge unchecked and leaves it out of the count", () => {
    renderStep(
      [
        charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
        charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
      ],
      ["FECR002"],
    );

    expect(screen.getByLabelText(/THEFT IN THE THIRD DEGREE/)).toBeChecked();
    expect(
      screen.getByLabelText(/BURGLARY IN THE THIRD DEGREE/),
    ).not.toBeChecked();
    expect(screen.getByRole("status")).toHaveTextContent("1 selected");
  });

  it("saves the change when a charge is unchecked or checked", async () => {
    const form = renderStep(
      [
        charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
        charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
      ],
      ["FECR002"],
    );

    await userEvent.click(screen.getByLabelText(/THEFT IN THE THIRD DEGREE/));
    expect(form.setChargesSelected).toHaveBeenCalledWith(["FECR001"], false);

    await userEvent.click(
      screen.getByLabelText(/BURGLARY IN THE THIRD DEGREE/),
    );
    expect(form.setChargesSelected).toHaveBeenCalledWith(["FECR002"], true);
    expect(form.setChargesSelected).toHaveBeenCalledTimes(2);
  });
});

describe("Select all", () => {
  const polkCharges = [
    charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
    charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
  ];

  it("shows for a jurisdiction with several charges, even as the only jurisdiction", () => {
    renderStep(polkCharges);

    expect(screen.getByLabelText("Select all")).toBeInTheDocument();
  });

  it("shows only on jurisdictions with several charges", () => {
    renderStep([
      ...polkCharges,
      charge("MONROE", "FECR003", "CRIMINAL MISCHIEF"),
    ]);

    expect(screen.getAllByLabelText("Select all")).toHaveLength(1);
  });

  it("hides for a jurisdiction with one charge", () => {
    renderStep([charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE")]);

    expect(screen.queryByLabelText("Select all")).not.toBeInTheDocument();
  });

  it.each([
    ["every charge is selected", true, false, []],
    ["some charges are selected", false, true, ["FECR002"]],
    ["no charges are selected", false, false, ["FECR001", "FECR002"]],
  ])(
    "when %s, is checked: %s and indeterminate: %s",
    (_, checked, indeterminate, deselectedIds) => {
      renderStep(polkCharges, deselectedIds);

      const selectAll = screen.getByLabelText("Select all") as HTMLInputElement;
      expect(selectAll.checked).toBe(checked);
      expect(selectAll.indeterminate).toBe(indeterminate);
    },
  );

  it.each([
    ["every charge is selected", [], ["FECR001", "FECR002"], false],
    ["some charges are selected", ["FECR002"], ["FECR002"], true],
    [
      "no charges are selected",
      ["FECR001", "FECR002"],
      ["FECR001", "FECR002"],
      true,
    ],
  ])(
    "when %s, a click sets only the charges that change",
    async (_, deselectedIds, changedIds, selected) => {
      const form = renderStep(polkCharges, deselectedIds);

      await userEvent.click(screen.getByLabelText("Select all"));

      expect(form.setChargesSelected).toHaveBeenCalledTimes(1);
      expect(form.setChargesSelected).toHaveBeenCalledWith(
        changedIds,
        selected,
      );
    },
  );

  it("leaves the charge selection off the printout", () => {
    renderStep([charge("POLK", "FECR001", "THEFT")]);

    expect(
      screen.getByRole("region", { name: "Select charges" }),
    ).toHaveStyleRule("display", "none", { media: "print" });
  });
});

it("puts its checkboxes inside the element Submit uses to find the first one", () => {
  renderStep([charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE")]);

  expect(
    screen.getByRole("checkbox").closest(`#${CHARGES_STEP_ID}`),
  ).not.toBeNull();
});

describe("no-charges error", () => {
  const polkCharges = [
    charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
    charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
  ];
  const NO_CHARGES = "Select at least one charge to submit.";

  it("says to select a charge when Submit is pressed with none selected", () => {
    renderStep(polkCharges, ["FECR001", "FECR002"], "submit");

    expect(screen.getByRole("alert")).toHaveTextContent(NO_CHARGES);
  });

  it("says to select a charge to print when Print is pressed with none selected", () => {
    renderStep(polkCharges, ["FECR001", "FECR002"], "print");

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one charge to print.",
    );
  });

  it("waits for Submit before saying anything", () => {
    renderStep(polkCharges, ["FECR001", "FECR002"]);

    expect(screen.queryByText(NO_CHARGES)).not.toBeInTheDocument();
  });

  it("clears once a charge is selected", () => {
    renderStep(polkCharges, ["FECR002"], "submit");

    expect(screen.queryByText(NO_CHARGES)).not.toBeInTheDocument();
  });
});

// Renders the step over a real form and opportunity with the given charge
// statuses, so selection and counts come from the real logic.
function renderWithStatuses(
  charges: UsIaEarlyDischargeCharge[],
  statuses: UsIaEarlyDischargeOpportunityUpdate["charges"],
  supervisorNames: Record<string, string> = {},
) {
  const opportunity = Object.assign(
    Object.create(UsIaEarlyDischargeOpportunity.prototype),
    {
      record: { formInformation: { charges } },
      updatesSubscription: { data: { charges: statuses } },
    },
  );
  const form = Object.assign(Object.create(UsIaEarlyDischargeForm.prototype), {
    opportunity,
    updatesSubscription: { data: {} },
    setChargesSelected: vi.fn(),
    supervisorName: (officerExternalId?: string) =>
      officerExternalId ? supervisorNames[officerExternalId] : undefined,
  }) as UsIaEarlyDischargeForm;

  render(
    <OpportunityFormProvider value={form}>
      <FormChargesStep />
    </OpportunityFormProvider>,
  );
  return form;
}

describe("locked rows", () => {
  const SEP_1 = Timestamp.fromDate(new Date(2026, 8, 1));
  const polkCharges = [
    charge("POLK", "FECR001", "THEFT IN THE THIRD DEGREE"),
    charge("POLK", "FECR002", "BURGLARY IN THE THIRD DEGREE"),
    charge("POLK", "FECR003", "CRIMINAL MISCHIEF"),
  ];

  it("a charge sent to ICON shows as a locked row with its dated status", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
    });

    const row = screen
      .getByText("THEFT IN THE THIRD DEGREE")
      .closest("[data-locked]");
    expect(row).not.toBeNull();
    expect(
      within(row as HTMLElement).getByText("Accepted by ICON Sep 1, 2026"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /THEFT IN THE THIRD DEGREE/ }),
    ).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: /BURGLARY IN THE THIRD DEGREE/ }),
    ).toBeChecked();
  });

  it("a charge with an unknown status shows as a locked row reading Unknown status", () => {
    renderWithStatuses(polkCharges, {
      FECR002: {
        iconSubmissionStatus:
          "ON_HOLD" as unknown as UsIaEarlyDischargeChargeStatus,
      },
    });

    expect(screen.getByText("Unknown status")).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: /BURGLARY IN THE THIRD DEGREE/ }),
    ).toBeNull();
  });

  it("Select all ignores locked rows", async () => {
    const form = renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "FAILURE", __loadedAt: SEP_1 },
    });

    const selectAll = screen.getByLabelText("Select all");
    expect(selectAll).toBeChecked();
    await userEvent.click(selectAll);

    expect(form.setChargesSelected).toHaveBeenCalledWith(
      ["FECR002", "FECR003"],
      false,
    );
  });

  it("hides Select all when only one charge can still be chosen", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR002: { iconSubmissionStatus: "IN_PROGRESS", __loadedAt: SEP_1 },
    });

    expect(screen.queryByLabelText("Select all")).toBeNull();
  });

  it("the selected count leaves out locked rows", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
    });

    expect(screen.getByText("2 selected")).toBeInTheDocument();
  });

  it("shows a failed charge's line in red, and drops the date when there is none", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "FAILURE", __loadedAt: SEP_1 },
      FECR002: { iconSubmissionStatus: "IN_PROGRESS" },
    });

    expect(screen.getByText("Failed Sep 1, 2026")).toHaveStyle({
      color: palette.signal.error,
    });
    expect(screen.getByText("Sent to ICON")).toBeInTheDocument();
  });

  it("shows a jurisdiction with every charge locked without checkboxes or Select all", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR002: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR003: { iconSubmissionStatus: "FAILURE", __loadedAt: SEP_1 },
    });

    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("hides the selected count when no charge has a checkbox", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR002: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR003: { iconSubmissionStatus: "FAILURE", __loadedAt: SEP_1 },
    });
    expect(screen.queryByText(/selected$/)).toBeNull();
    cleanup();

    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUPERVISOR_REVIEW" },
    });
    expect(screen.queryByText(/selected$/)).toBeNull();
  });

  describe("during review", () => {
    const inReviewSep1 = {
      iconSubmissionStatus: "SUPERVISOR_REVIEW",
      submittedForApproval: {
        by: "officer@example.com",
        date: SEP_1,
        officerDetails: {},
      },
    } as const;

    it("shows every charge as a locked row with no checkboxes or Select all", () => {
      renderWithStatuses(polkCharges, {
        FECR001: inReviewSep1,
        FECR003: {
          iconSubmissionStatus: "REVISIONS_REQUESTED",
          revisionsRequested: {
            by: "supervisor@example.com",
            date: SEP_1,
            supervisorDetails: {},
            note: "Add restitution.",
          },
        },
      });

      expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
      expect(screen.queryByLabelText("Select all")).toBeNull();
      polkCharges.forEach(({ description }) =>
        expect(
          screen.getByText(description).closest("[data-locked]"),
        ).not.toBeNull(),
      );
      expect(
        within(
          screen
            .getByText("CRIMINAL MISCHIEF")
            .closest("[data-locked]") as HTMLElement,
        ).getByText("Sent back for revisions on Sep 1, 2026"),
      ).toBeInTheDocument();
    });

    it("a sent-back locked row names the sender", () => {
      renderWithStatuses(polkCharges, {
        FECR001: inReviewSep1,
        FECR003: {
          iconSubmissionStatus: "REVISIONS_REQUESTED",
          revisionsRequested: {
            by: "supervisor@example.com",
            date: SEP_1,
            supervisorDetails: { name: "Jo Supervisor" },
            note: "Add restitution.",
          },
        },
      });

      expect(
        within(
          screen
            .getByText("CRIMINAL MISCHIEF")
            .closest("[data-locked]") as HTMLElement,
        ).getByText("Sent back by Jo Supervisor on Sep 1, 2026"),
      ).toBeInTheDocument();
    });

    it("an in-review row reads its sent date, and a left-out eligible row has no status line", () => {
      renderWithStatuses(polkCharges, { FECR001: inReviewSep1 });

      const row = (description: string) =>
        screen.getByText(description).closest("[data-locked]") as HTMLElement;
      expect(
        within(row("THEFT IN THE THIRD DEGREE")).getByText(
          "Sent for supervisor review on Sep 1, 2026",
        ),
      ).toBeInTheDocument();
      expect(row("BURGLARY IN THE THIRD DEGREE")).toHaveTextContent(
        /^BURGLARY IN THE THIRD DEGREE/,
      );
    });

    it("each in-review row names the supervisor of the officer who sent it", () => {
      const sentBy = (externalId: string) => ({
        ...inReviewSep1,
        submittedForApproval: {
          ...inReviewSep1.submittedForApproval,
          officerDetails: { externalId },
        },
      });
      renderWithStatuses(
        polkCharges,
        { FECR001: sentBy("OFFICER-A"), FECR003: sentBy("OFFICER-B") },
        { "OFFICER-A": "Pat Reviewer", "OFFICER-B": "Sam Other" },
      );

      const line = (description: string, text: string) =>
        within(
          screen.getByText(description).closest("[data-locked]") as HTMLElement,
        ).getByText(text);
      expect(
        line(
          "THEFT IN THE THIRD DEGREE",
          "Sent to Pat Reviewer on Sep 1, 2026",
        ).closest(".fs-exclude"),
      ).not.toBeNull();
      expect(
        line("CRIMINAL MISCHIEF", "Sent to Sam Other on Sep 1, 2026"),
      ).toBeInTheDocument();
    });

    it("a left-out eligible row keeps its dot's space but shows no dot, so it claims no status", () => {
      renderWithStatuses(polkCharges, { FECR001: inReviewSep1 });

      const dot = (description: string) =>
        screen.getByText(description).closest("[data-locked]")
          ?.firstElementChild;
      expect(dot("BURGLARY IN THE THIRD DEGREE")).toHaveStyleRule(
        "background-color",
        "transparent",
      );
      expect(dot("THEFT IN THE THIRD DEGREE")).not.toHaveStyleRule(
        "background-color",
        "transparent",
      );
    });

    it("clicking a charge saves nothing", async () => {
      const form = renderWithStatuses(polkCharges, { FECR001: inReviewSep1 });

      await userEvent.click(screen.getByText("THEFT IN THE THIRD DEGREE"));
      await userEvent.click(screen.getByText("BURGLARY IN THE THIRD DEGREE"));

      expect(form.setChargesSelected).not.toHaveBeenCalled();
    });
  });

  it("keeps a sent-back charge choosable beside a locked one", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
      FECR002: { iconSubmissionStatus: "REVISIONS_REQUESTED" },
    });

    expect(
      screen.getByRole("checkbox", { name: /BURGLARY IN THE THIRD DEGREE/ }),
    ).toBeChecked();
  });

  it("a failed locked row shows its dated status without the ICON warning", () => {
    renderWithStatuses(
      [
        ...polkCharges,
        charge("LINN", "FECR009", "FORGERY IN THE SECOND DEGREE"),
      ],
      {
        FECR009: {
          iconSubmissionStatus: "FAILURE",
          __loadedAt: SEP_1,
          errorMessage: "ATG: offender record locked",
        },
      },
    );

    const row = screen
      .getByText("FORGERY IN THE SECOND DEGREE")
      .closest("[data-locked]") as HTMLElement;
    expect(within(row).getByText("Failed Sep 1, 2026")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "ICON didn't accept this report. Enter it in ICON by hand.",
      ),
    ).toBeNull();
    expect(screen.queryByText("ATG: offender record locked")).toBeNull();
  });

  it("lays a locked row out in one line, like a checkbox row", () => {
    renderWithStatuses(polkCharges, {
      FECR001: { iconSubmissionStatus: "SUCCESS", __loadedAt: SEP_1 },
    });

    const row = screen
      .getByText("THEFT IN THE THIRD DEGREE")
      .closest("[data-locked]");
    expect(row).toHaveStyleRule("flex-direction", "row");
  });
});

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

import Avatar from "boring-avatars";
import { rem } from "polished";
import { Link } from "react-router-dom";
import styled from "styled-components";

import { palette, spacing, typography } from "~design-system";

/**
 * The parole case profile's styles, copied from the staff app's
 * ParoleCaseProfileLayout, CaseProfileSidebar, ParoleSidebarBanner, and
 * shared.tsx so the resident page reads the same way. A library cannot import
 * from the app, so these are duplicated for now; the two should converge in a
 * shared library.
 */

/** Top and bottom inner padding of the sidebar info card. */
const SIDEBAR_PADDING_VERTICAL = rem(spacing.lg);

/**
 * Left and right inner padding of the sidebar info card. Rules that run edge
 * to edge pull out by this same amount.
 */
const SIDEBAR_PADDING_HORIZONTAL = rem(spacing.md);

// Max-width and padding come from the staff app's page shell.
export const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
  padding-bottom: 1.5rem;
`;

// The Wrapper column would otherwise stretch the link across the page.
export const BackLink = styled(Link)`
  ${typography.Sans14};

  align-self: flex-start;
  color: ${palette.slate85};
  display: block;
  min-height: 0;
  min-width: 0;
  padding: 0;
  text-decoration: none !important;
  transition: color ease 500ms;

  &:hover,
  &:focus {
    color: ${palette.pine2};
  }

  /* The staff app's global stylesheet removes the default focus outline from
     links, so without this a keyboard user can't see the link has focus. */
  &:focus-visible {
    outline: 2px solid ${palette.signal.links};
    outline-offset: 2px;
  }

  & i {
    font-size: 1rem;
    margin-right: ${rem(spacing.md)};
  }
`;

export const CaseProfileLayout = styled.div`
  display: flex;
  gap: ${rem(spacing.lg)};
`;

export const SidebarColumn = styled.div`
  flex: 0 0 30%;
  min-width: 0;
  display: flex;
  flex-direction: column;
`;

// Everything in the main column describes the resident, so FullStory excludes
// the whole column.
export const MainColumn = styled.div.attrs({ className: "fs-exclude" })`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.lg)};
`;

// The card clips so the banner's corners and the foot bands follow its
// radius. The card shows the resident's name and IDs, so FullStory excludes
// it.
export const InfoCard = styled.div.attrs({ className: "fs-exclude" })`
  border: 1px solid ${palette.slate20};
  border-radius: ${rem(10)};
  background-color: ${palette.white};
  overflow: hidden;
`;

export const BannerSlot = styled.div`
  margin: -1px -1px 0;
  border-top-left-radius: inherit;
  border-top-right-radius: inherit;
  overflow: hidden;
`;

const BannerElement = styled.div`
  height: ${rem(65)};
  overflow: hidden;
  position: relative;

  & svg {
    height: auto;
    left: 0;
    position: absolute;
    top: 50%;
    transform: translateY(-50%);
    width: 100%;
  }
`;

/**
 * Returns the first and last initials of the provided name, which seed the banner.
 *
 * @param name The resident's full name.
 */
function avatarInitials(name: string): string {
  return name
    .split(" ")
    .map((part) => part.charAt(0))
    .filter((_initial, i, parts) => i === 0 || i === parts.length - 1)
    .join("");
}

/**
 * The gradient band across the top of the sidebar card: the same marble
 * pattern the ui lib's PersonGradientBanner draws for this person. Copied
 * rather than imported, because the ui lib's styled-components theme typings
 * are outside this lib's typecheck.
 *
 * @param name The resident's full name, seeded the same way as their avatar.
 */
export function SidebarBanner({ name }: { name: string }) {
  return (
    <BannerElement aria-hidden="true">
      <Avatar
        variant="marble"
        name={avatarInitials(name)}
        colors={palette.data.profileColorOrder}
        square
      />
    </BannerElement>
  );
}

export const InfoCardBody = styled.div`
  padding: ${SIDEBAR_PADDING_VERTICAL} ${SIDEBAR_PADDING_HORIZONTAL};
`;

export const SectionStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1rem;
`;

export const Hr = styled.hr`
  border: none;
  border-top: 1px solid ${palette.slate10};
  margin: 0;
  width: 100%;
`;

export const FullWidthHr = styled(Hr)`
  width: auto;
  margin: 0 -${SIDEBAR_PADDING_HORIZONTAL};
`;

/** The resident's name and the short lines under it at the top of the sidebar. */
export const IdentityBlock = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
`;

export const PersonName = styled.h1`
  ${typography.Serif24}
  color: ${palette.pine2};
  margin: 0;
`;

export const IdentityDetails = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
`;

export const IdentityDetail = styled.div`
  ${typography.Sans14}
  line-height: ${rem(24)};
  color: ${palette.slate80};
`;

/** Facts stacked down the card. */
export const FactList = styled.dl`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin: 0;
`;

/** A fact's label above its value, 4px apart. */
export const Fact = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${rem(spacing.xs)};
`;

export const FactLabel = styled.dt`
  ${typography.Sans14}
  color: ${palette.slate85};
`;

/** A fact's value. Bold when it is something TCU has to act on. */
export const FactValue = styled.dd<{ $isEmphasized?: boolean }>`
  ${typography.Sans14}
  color: ${palette.pine1};
  font-weight: ${({ $isEmphasized }) => ($isEmphasized ? 600 : 400)};
  margin: 0;
`;

/** The earliest release's type and date, the card's one larger value. */
export const EmphasizedFactValue = styled(FactValue)`
  ${typography.Sans16}
  font-weight: 600;
`;

export const FactCaption = styled.div`
  ${typography.Sans14}
  color: ${palette.slate70};
`;

/** A collapsible band at the foot of the card, such as the release audit. */
export const DisclosureSection = styled.div`
  border-top: 1px solid ${palette.slate10};
  background-color: ${palette.marble2};
`;

export const DisclosureButton = styled.button`
  ${typography.Sans14}
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: ${rem(14)} ${SIDEBAR_PADDING_HORIZONTAL};
  border: none;
  background: none;
  color: ${palette.pine1};
  font-weight: 600;
  text-align: left;
  cursor: pointer;

  &:hover {
    color: ${palette.pine3};
  }

  &[aria-expanded="true"] svg {
    transform: rotate(180deg);
  }
`;

export const DisclosureBody = styled.div`
  padding: 0 ${SIDEBAR_PADDING_HORIZONTAL} ${rem(spacing.md)};
`;

export const Message = styled.div`
  ${typography.Body16}
  color: ${palette.slate70};
`;

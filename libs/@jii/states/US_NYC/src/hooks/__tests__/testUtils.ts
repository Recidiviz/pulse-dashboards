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

import type {
  OrganizationAddress,
  OrganizationPhoneNumber,
  OrganizationWebsite,
  ResourceDetail,
  ResourceSummary,
} from "../../types";

export function makeAddress(
  id: number,
  address = "123 Main St",
  options: { label?: string } = {},
): OrganizationAddress {
  return { id, address, label: options.label, googlePlaceId: undefined };
}

export function makePhone(
  id: number,
  phoneNumber = "555-0000",
  options: { label?: string; addressId?: number } = {},
): OrganizationPhoneNumber {
  return {
    id,
    phoneNumber,
    label: options.label,
    addressId: options.addressId,
  };
}

export function makeWebsite(
  id: number,
  url = "https://example.com",
  options: { addressId?: number } = {},
): OrganizationWebsite {
  return { id, url, addressId: options.addressId };
}

export function makeResourceDetail(
  organizationId: number,
  options: {
    name?: string;
    description?: string;
    categories?: Array<{ category: string; subcategory: string }>;
    tags?: string[];
    addresses?: OrganizationAddress[];
    phoneNumbers?: OrganizationPhoneNumber[];
    websites?: OrganizationWebsite[];
  } = {},
): ResourceDetail {
  return {
    organizationId,
    name: options.name ?? "Test Resource",
    description: options.description,
    categories: options.categories ?? [],
    tags: options.tags ?? [],
    hasFactSheet: false,
    boroughs: [],
    addresses: options.addresses ?? [],
    phoneNumbers: options.phoneNumbers ?? [],
    websites: options.websites ?? [],
  };
}

export function makeResource(
  organizationId: number,
  categories: Array<{ category: string; subcategory: string }> = [],
  tags: string[] = [],
  options: { name?: string; description?: string; boroughs?: string[] } = {},
): ResourceSummary {
  return {
    organizationId,
    name: options.name ?? `Resource ${organizationId}`,
    description: options.description,
    categories,
    tags,
    primaryContactMethod: undefined,
    primaryContactValue: undefined,
    hasFactSheet: false,
    boroughs: options.boroughs ?? [],
  };
}

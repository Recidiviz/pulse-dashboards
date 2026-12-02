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

import { useEffect, useRef, useState } from "react";

import { SearchIcon, SearchInput, SearchInputWrapper } from "./tableStyles";

const SEARCH_DEBOUNCE_MS = 300;

// The module rejects longer queries.
const MAX_QUERY_LENGTH = 100;

type Props = {
  /** What the box says before the user types, which is also its label. */
  label: string;
  onSearch: (query: string) => void;
};

/**
 * The search box above the resident list. Debounces the search and skips it
 * when the trimmed text has not changed, mount included.
 */
export function ResidentSearchInput({ label, onSearch }: Props) {
  const [value, setValue] = useState("");
  const lastSearched = useRef("");

  useEffect(() => {
    const query = value.trim();
    if (query === lastSearched.current) return undefined;
    const timeout = setTimeout(() => {
      lastSearched.current = query;
      onSearch(query);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timeout);
  }, [value, onSearch]);

  return (
    <SearchInputWrapper>
      <SearchIcon />
      <SearchInput
        className="fs-exclude"
        type="search"
        value={value}
        maxLength={MAX_QUERY_LENGTH}
        placeholder={label}
        aria-label={label}
        onChange={(event) => setValue(event.target.value)}
      />
    </SearchInputWrapper>
  );
}

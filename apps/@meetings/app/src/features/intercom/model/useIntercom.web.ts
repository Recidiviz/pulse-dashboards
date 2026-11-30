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

import Intercom, { show } from "@intercom/messenger-js-sdk";
import { useEffect } from "react";

import { useUserContext } from "~@meetings/app/entities/user";
import { env } from "~@meetings/app/shared/config";

export function useIntercom() {
  const { name, email, segmentId, intercomId, intercomJwt } = useUserContext();

  useEffect(() => {
    if (!env.EXPO_PUBLIC_INTERCOM_APP_ID || !(intercomJwt || intercomId))
      return;
    Intercom({
      app_id: env.EXPO_PUBLIC_INTERCOM_APP_ID,
      name,
      email,
      user_id: segmentId,
      // Intercom deprecated Identity Verification (user_hash) in favour of a
      // signed JWT. Keep falling back to the hash so the Messenger stays
      // verified if this ships before the Auth0 action that mints the token.
      ...(intercomJwt
        ? { intercom_user_jwt: intercomJwt }
        : { user_hash: intercomId }),
      // Marks the contact as a Meetings user so Intercom audiences can target
      // them directly. Without a person-level attribute the only options are a
      // hand-maintained tag or a page-URL rule, and neither works on mobile,
      // where there is no URL.
      uses_meetings: true,
    });
  }, [name, email, segmentId, intercomId, intercomJwt]);

  return { openMessenger: show };
}

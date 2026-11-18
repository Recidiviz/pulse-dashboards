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

/**
 * Every event the app sends to Segment. `track` prefixes each with
 * `frontend_meetings_`, so `meeting_started` arrives as
 * `frontend_meetings_meeting_started`.
 */
export type AnalyticsEventName =
  // Starting a meeting
  | "meeting_started"
  | "audio_upload_started"

  // Recording lifecycle
  | "recording_paused"
  | "recording_resumed"
  | "meeting_end_confirmed"
  | "meeting_end_cancelled"
  | "meeting_discard_confirmed"
  | "meeting_discard_cancelled"
  | "still_there_keep_recording"
  | "still_there_stop_recording"
  | "meeting_modal_minimized"
  | "meeting_modal_expanded"
  | "meeting_notepad_updated"

  // Audio upload
  | "audio_upload_file_added"
  | "audio_upload_file_removed"
  | "audio_upload_confirmed"
  | "audio_upload_cancel_pressed"
  | "audio_upload_discarded"
  | "audio_upload_discard_cancelled"
  | "audio_upload_error_retried"
  | "audio_upload_error_closed"
  | "audio_upload_notes_saved"
  | "audio_upload_notes_discarded"

  // Reviewing meeting output
  | "meeting_tab_clicked"
  | "case_notes_copied"
  | "case_note_edited"
  | "case_note_shared"
  | "print_button_clicked"
  | "notepad_notes_copied"
  | "section_review_checkbox_toggled"
  | "section_approved"
  | "unreviewed_output_prompt_resolved"
  | "output_voted"
  | "output_vote_message_submitted"
  | "action_item_completion_toggled"
  | "action_item_edited"
  | "action_item_added"
  | "action_item_deleted"
  | "action_items_edit_mode_toggled"
  | "audio_player_opened"
  | "audio_play_clicked"
  | "audio_playback_rate_changed"

  // Profile and list pages
  | "cni_summary_viewed"
  | "cni_summary_citation_viewed"
  | "cni_summary_voted"
  | "cni_summary_feedback_message_submitted"
  | "success_planner_sent"
  | "success_planner_send_cancelled"
  | "success_planner_opened"
  | "success_planner_printed"
  | "draft_case_note_sheet_opened"
  | "persons_list_sorted"
  | "meetings_list_sorted"

  // Onboarding
  | "onboarding_step_viewed"
  | "onboarding_completed"
  | "onboarding_mic_permission_requested"
  | "onboarding_mic_not_working_clicked"
  | "onboarding_no_mic_help_clicked"

  // App-level
  | "feedback_launcher_opened"
  | "app_update_prompt_resolved"
  | "ota_update_apply_clicked"
  | "offline_sync_retry_clicked"
  | "logged_out"
  | "state_switched";

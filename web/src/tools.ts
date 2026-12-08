// The app's tools for AI clients (Claude, Cursor, ...). The Gateway serves
// them at /mcp and calls each with the signed-in user; the app never speaks
// MCP itself.
import { ToolError, defineTools } from "@every-app/sdk/server";
import { z } from "zod";
import * as folders from "@/server/folders";
import * as meetings from "@/server/meetings";
import { getPrep, prepForMeeting } from "@/server/prep/preps";

export const tools = defineTools(
  {
    list_meetings: {
      description:
        "List the meetings the user can read: their own and the team's, newest first. Pass folderId (from list_folders) for one folder's meetings.",
      risk: "read",
      input: z.object({ folderId: z.string().uuid().optional() }).strict(),
      handler: (input, { user }) => meetings.listMeetings(user, input),
    },
    list_folders: {
      description:
        "List the user's folders: their private ones and the team's (space: private or team).",
      risk: "read",
      input: z.object({}).strict(),
      handler: (_input, { user }) => folders.listFolders(user),
    },
    get_meeting: {
      description:
        "One meeting with its notes and transcript. A segment's speaker is me (the person who recorded) or them (everyone else on the call); speakers says what to call each side, from the calendar's guests.",
      risk: "read",
      input: z.object({ id: z.string().uuid() }).strict(),
      handler: async (input, { user }) =>
        (await meetings.getMeeting(user, input.id)) ??
        raise("No meeting with that id"),
    },
    get_meeting_prep: {
      description:
        "The user's prep for a meeting: who the outside guests are (web research with sources) and what their mail with them says (what was last said, what is open, what was promised). Pass meetingId (from list_meetings) for a recorded meeting, or eventId for a Google Calendar event. Private to the user. Null when there is none; it is written before meetings with outside guests, or when the user opens it in Scribe.",
      risk: "read",
      input: z
        .object({
          meetingId: z.string().uuid().optional(),
          eventId: z
            .string()
            .regex(/^[A-Za-z0-9_-]{1,255}$/)
            .optional(),
        })
        .strict()
        .refine(
          (input) => Boolean(input.meetingId) !== Boolean(input.eventId),
          {
            message: "Pass meetingId or eventId, one of the two.",
          },
        ),
      handler: async (input, { user, request }) => {
        // A tool call reaches the Worker from the Gateway: its URL isn't the
        // page's, so the page's link is left out.
        const origin = new URL(request.url).origin;
        const prep = input.meetingId
          ? await prepForMeeting(user, input.meetingId, origin)
          : await getPrep(user, input.eventId!, origin);
        if (!prep) return { prep: null };
        const { url: _url, ...rest } = prep;
        return { prep: rest };
      },
    },
    set_meeting_visibility: {
      description:
        "Make one of the user's own meetings private, or visible to the whole team.",
      risk: "write",
      idempotent: true,
      input: z
        .object({
          id: z.string().uuid(),
          visibility: z.enum(["private", "team"]),
        })
        .strict(),
      handler: async (input, { user }) =>
        (await meetings.updateMeeting(user, input.id, {
          visibility: input.visibility,
        })) ?? raise("No meeting of yours with that id"),
    },
  },
  {
    instructions:
      "Never guess ids: call list_meetings or list_folders first when an id isn't already known.",
  },
);

/** A message the model may read; any other error reaches it as "Internal error". */
function raise(message: string): never {
  throw new ToolError(message);
}

import { describe, expect, it } from "vitest";
import { callLinkIn, conferenceUrlOf } from "./callLinks";

// Invites shaped like the real ones; every id, code and token is made up.

const ZOOM =
  "https://us06web.zoom.us/j/81234567890?pwd=aBcDeFgHiJkLmNoPqRsTuVwXyZ.1";

/** A Calendly booking with a Zoom location, as it lands in Google Calendar. */
const calendlyZoom = {
  summary: "Intro call between Ben and Dana Kim",
  location: ZOOM,
  description: `Event Name: 30 Minute Meeting

Location: This is a Zoom web conference.
You can join this meeting from your computer, tablet, or smartphone.
${ZOOM}

You can also dial in using your phone.
United States: +1 646 558 8656
Find your local number: https://us06web.zoom.us/u/kbXyZ12345

Meeting ID: 812 3456 7890

Need to make changes to this event?
Cancel: https://calendly.com/cancellations/0f6c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b
Reschedule: https://calendly.com/reschedulings/0f6c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b

Powered by Calendly.com`,
};

const TEAMS =
  "https://teams.microsoft.com/l/meetup-join/19%3ameeting_NzQ0ZTk2YjQtOGM2Ny00YjM1LWE2ZjItZWI4ZDU0YjA4NDJk%40thread.v2/0?context=%7b%22Tid%22%3a%2272f988bf-86f1-41af-91ab-2d7cd011db47%22%2c%22Oid%22%3a%22d1e3f6c2-8a4b-4c7d-9e0f-1a2b3c4d5e6f%22%7d";

/** An invite from Outlook: the link is in the body, "Need help?" first. */
const teamsInvite = {
  summary: "Quarterly review",
  location: "Microsoft Teams Meeting",
  description: `________________________________________________________________________________
Microsoft Teams Need help?<https://aka.ms/JoinTeamsMeeting?omkt=en-US>
Join the meeting now<${TEAMS}>
Meeting ID: 245 678 901 234
Passcode: aB3cD4
________________________________
Dial in by phone
+1 323-849-4874,,123456789#<tel:+13238494874,,123456789#> United States, Los Angeles
Find a local number<https://dialin.teams.microsoft.com/a1b2c3d4-e5f6-7890-abcd-ef1234567890?id=123456789>
Phone conference ID: 123 456 789#
For organizers: Meeting options<https://teams.microsoft.com/meetingOptions/?organizerId=d1e3f6c2-8a4b-4c7d-9e0f-1a2b3c4d5e6f&tenantId=72f988bf-86f1-41af-91ab-2d7cd011db47&threadId=19_meeting_NzQ0ZTk2YjQtOGM2Ny00YjM1LWE2ZjItZWI4ZDU0YjA4NDJk@thread.v2&messageId=0&language=en-US> | Reset dial-in PIN<https://dialin.teams.microsoft.com/usp/pstnconferencing>
________________________________________________________________________________`,
};

describe("an event's call link", () => {
  it("is Google's conference data first", () => {
    expect(
      conferenceUrlOf({
        hangoutLink: "https://meet.google.com/abc-defg-hij",
        description: `Join Zoom: ${ZOOM}`,
      }),
    ).toBe("https://meet.google.com/abc-defg-hij");
    expect(
      conferenceUrlOf({
        conferenceData: {
          entryPoints: [
            { entryPointType: "phone", uri: "tel:+1-646-558-8656" },
            { entryPointType: "video", uri: ZOOM },
          ],
        },
      }),
    ).toBe(ZOOM);
  });

  it("is the Zoom link of a Calendly booking", () => {
    expect(conferenceUrlOf(calendlyZoom)).toBe(ZOOM);
    // Only in the description, behind the dial-in numbers' page: still Zoom's
    // join link, never "Find your local number" or Calendly's.
    expect(conferenceUrlOf({ ...calendlyZoom, location: undefined })).toBe(
      ZOOM,
    );
  });

  it("is the join link of a Teams invite, never its other links", () => {
    expect(conferenceUrlOf(teamsInvite)).toBe(TEAMS);
  });

  it("is the link inside Outlook's Safe Links or Google's redirect", () => {
    const safe = `https://nam06.safelinks.protection.outlook.com/?url=${encodeURIComponent(TEAMS)}&data=05%7C02%7Cdana%40example.com%7C1a2b3c%7C0%7C638700000000000000&sdata=AbCdEf%2BgHiJk%3D&reserved=0`;
    expect(
      conferenceUrlOf({
        location: "Microsoft Teams Meeting",
        description: teamsInvite.description.replace(TEAMS, safe),
      }),
    ).toBe(TEAMS);
    expect(
      callLinkIn(
        `Join: https://www.google.com/url?q=${encodeURIComponent(ZOOM)}&sa=D&source=calendar&ust=1765300000000000&usg=AOvVaw0abc`,
      ),
    ).toBe(ZOOM);
  });

  it("is read out of an HTML description", () => {
    expect(
      callLinkIn(
        `<p>Agenda: <a href="https://docs.google.com/document/d/1AbC/edit">doc</a></p><p><a href="https://acme.zoom.us/j/95512345678?pwd=xYz&amp;uname=Ben">Join Zoom Meeting</a></p>`,
      ),
    ).toBe("https://acme.zoom.us/j/95512345678?pwd=xYz&uname=Ben");
  });

  it("is the first call link when there are two", () => {
    // The location wins over the description.
    expect(
      conferenceUrlOf({
        location: "https://meet.google.com/xyz-abcd-efg",
        description: `Join Zoom Meeting\n${ZOOM}`,
      }),
    ).toBe("https://meet.google.com/xyz-abcd-efg");
    // In one text, the first that is a call: not the agenda before it.
    expect(
      callLinkIn(
        `Agenda: https://docs.google.com/document/d/1AbC/edit.\nJoin Zoom: ${ZOOM}\nBackup: https://meet.google.com/xyz-abcd-efg`,
      ),
    ).toBe(ZOOM);
  });

  it("is found for each provider's link shapes", () => {
    for (const link of [
      "https://zoom.us/j/1234567890",
      "https://us02web.zoom.us/w/81234567890?tk=abc",
      "https://zoom.us/my/dana.kim",
      "https://app.zoom.us/wc/join/81234567890",
      "https://acme.zoomgov.com/j/1601234567",
      "https://teams.microsoft.com/meet/24567890123?p=aBcDeF",
      "https://teams.live.com/meet/9876543210987?p=XyZ",
      "https://gov.teams.microsoft.us/l/meetup-join/19%3ameeting_x%40thread.v2/0",
      "https://meet.google.com/abc-defg-hij",
      "https://meet.google.com/lookup/acme-standup",
      "https://acme.webex.com/acme/j.php?MTID=m0123456789abcdef0123456789abcdef",
      "https://acme.webex.com/meet/dana.kim",
      "https://whereby.com/acme-standup",
      "https://acme.whereby.com/design-review",
      "https://meet.around.co/r/acme-standup",
      "https://meet.jit.si/AcmeWeeklyStandup",
      "https://8x8.vc/vpaas-magic-cookie-0123456789abcdef/AcmeStandup",
      "https://meet.goto.com/123456789",
      "https://global.gotomeeting.com/join/123456789",
      "https://v.ringcentral.com/join/123456789",
      "https://facetime.apple.com/join#v=1&p=AbCdEfGh&k=XyZ",
      "https://app.slack.com/huddle/T01ABCDEF/C02GHIJKL",
    ]) {
      expect(callLinkIn(`Join: ${link}`), link).toBe(new URL(link).href);
    }
  });

  it("is never a link that isn't a way into a call", () => {
    for (const text of [
      "https://us06web.zoom.us/u/kbXyZ12345",
      "https://zoom.us/download",
      "https://zoom.us/meeting/register/tJ0abc",
      "https://aka.ms/JoinTeamsMeeting?omkt=en-US",
      "https://teams.microsoft.com/meetingOptions/?organizerId=1",
      "https://dialin.teams.microsoft.com/usp/pstnconferencing",
      "https://meet.google.com/",
      "https://www.webex.com/downloads.html",
      "https://whereby.com/information/tos",
      "https://calendly.com/reschedulings/0f6c1a2b",
      "https://docs.google.com/document/d/1AbC/edit",
      // Not https, or a look-alike host.
      "http://zoom.us/j/1234567890",
      "zoommtg://zoom.us/join?confno=1234567890",
      "https://zoom.us.example.com/j/1234567890",
      "https://notzoom.us/j/1234567890",
      "https://dana@zoom.us/j/1234567890",
      "Room 4B, 2nd floor",
    ]) {
      expect(callLinkIn(text), text).toBeNull();
    }
    expect(conferenceUrlOf({})).toBeNull();
    expect(
      conferenceUrlOf({ hangoutLink: "http://meet.google.com/abc-defg-hij" }),
    ).toBeNull();
  });
});

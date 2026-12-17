/**
 * Saved replies, written like GoHighLevel snippets but with the merge fields
 * already filled in for the customer on screen ({{contact.first_name}},
 * {{appointment.start_time}}, …), so a click drops in a ready-to-send text.
 * Only replies that are true for this customer are offered: no "on our way"
 * without a visit today, no "estimate sent" for a draft, no invoice before one.
 */
import { dayLabel, firstName, time } from "@/lib/format";
import type { Appointment, AppointmentType, Estimate, Job } from "@/types";

export interface QuickReply {
  id: string;
  label: string;
  text: string;
}

export interface QuickReplyContext {
  customerName: string;
  companyName: string;
  /** The person sending: the signed-in user. */
  senderName: string;
  /** Who is going out to the customer, when a visit is booked. */
  techName?: string;
  /** The customer's next visit that is still to happen (or under way), when one is booked. */
  appointment?: Pick<Appointment, "start" | "type" | "status">;
  /** Their latest estimate. */
  estimate?: Pick<Estimate, "number" | "status">;
  /** Their latest finished job (completed or invoiced). */
  lastJob?: Pick<Job, "status">;
}

/** How a visit reads inside a sentence: "your site visit". */
const VISIT_PHRASE: Record<AppointmentType, string> = {
  site_visit: "site visit",
  job: "crew visit",
  maintenance: "maintenance visit",
  follow_up: "follow-up visit",
};

/** "tomorrow at 9:00 AM" · "Wed, Dec 9 at 1:30 PM" */
function when(start: string): string {
  const day = dayLabel(start);
  return `${day === "Today" || day === "Tomorrow" ? day.toLowerCase() : day} at ${time(start)}`;
}

export function quickReplies(context: QuickReplyContext): QuickReply[] {
  const { appointment, estimate, lastJob } = context;
  const first = firstName(context.customerName);
  const tech = context.techName ? firstName(context.techName) : "our technician";
  const replies: QuickReply[] = [];

  // On the way or running late only on the day of the visit, and only until the crew is on site.
  if (appointment && appointment.status !== "in_progress" && dayLabel(appointment.start) === "Today") {
    replies.push(
      {
        id: "on-our-way",
        label: "On our way",
        text: `Hi ${first}, ${tech} is on the way and should be there in about 20 minutes.`,
      },
      {
        id: "running-late",
        label: "Running 15 min late",
        text: `Hi ${first}, quick heads-up: ${tech} is running about 15 minutes behind. Sorry for the wait, and thanks for your patience.`,
      },
    );
  }
  // A visit still to come can be confirmed; one already on its way or under way needs neither that nor another offer.
  if (!appointment) {
    replies.push({
      id: "offer-visit",
      label: "Offer a visit",
      text: `Hi ${first}, we'd be glad to come take a look. What days and times work best for you this week?`,
    });
  } else if (appointment.status === "scheduled" || appointment.status === "confirmed") {
    replies.push({
      id: "confirm-visit",
      label: "Confirm the appointment",
      text: `Hi ${first}, can we confirm ${when(appointment.start)} for your ${VISIT_PHRASE[appointment.type]}? Reply YES to confirm, or let us know what works better.`,
    });
  }
  // Only an estimate that went out is in their inbox — never a draft, and nothing once they have answered.
  if (estimate && (estimate.status === "sent" || estimate.status === "viewed")) {
    replies.push({
      id: "estimate-sent",
      label: "Estimate sent",
      text: `Hi ${first}! Your estimate (${estimate.number}) is in your inbox. Happy to walk through it by phone whenever suits you.`,
    });
  }
  replies.push(
    {
      id: "call-shortly",
      label: "Calling you shortly",
      text: `Thanks, ${first}! This is ${firstName(context.senderName)} from ${context.companyName}. I'll give you a call in the next few minutes.`,
    },
    {
      id: "ask-photos",
      label: "Ask for photos",
      text: `Hi ${first}, could you text us a couple of photos of the area and any model labels? It helps us bring the right parts the first time.`,
    },
  );
  if (lastJob?.status === "invoiced") {
    replies.push({
      id: "invoice-ready",
      label: "Invoice ready",
      text: `Hi ${first}, your invoice is ready. You can pay securely from the link in your email, and reply here with any questions.`,
    });
  }
  if (lastJob && (lastJob.status === "completed" || lastJob.status === "invoiced")) {
    replies.push({
      id: "review-request",
      label: "Ask for a review",
      text: `Thanks again for choosing ${context.companyName}, ${first}! If you have a minute, a quick Google review helps our team a lot.`,
    });
  }
  return replies;
}

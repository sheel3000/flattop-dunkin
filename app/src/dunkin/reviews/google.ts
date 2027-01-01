// The one place that deals with Google. Today: open the review on Google, where a person signed in as the store's owner or manager pastes the reply.
//
// Posting a reply from here needs Google's Business Profile API, and that needs, in this order:
//   1. Google's approval of a Google Cloud project for the Business Profile APIs (an application form; until then the allowance is zero calls a minute)
//   2. the owner's own Google sign-in and his express consent, scope https://www.googleapis.com/auth/business.manage, for listings that are verified
//   3. an edge function that holds his token (never this page) and, on a tap by a person, calls
//      PUT https://mybusiness.googleapis.com/v4/accounts/{account}/locations/{location}/reviews/{review}/reply   body {"comment": "..."}
//      (newer and still alpha: PATCH https://businessprofilereviews.googleapis.com/v1alpha/locations/{location}/reviews/{review}/reply)
//   4. each store's Google account and location number, and Google's own review ids: the ids on file here come from the public page and may not be the same
// Google reviews every reply before it shows, so after posting the state must be read back (PENDING, APPROVED or REJECTED).
// When that exists, set CAN_POST and write postReply(): the button on the Inbox already asks CAN_POST which of the two it is.
export const CAN_POST = false;
export async function postReply(_reviewId: string, _comment: string): Promise<never> { throw new Error("Posting to Google isn't connected."); }
/** Only Google's own address is ever opened */
export const googleLink = (link: string | null | undefined, place?: string | null) => (link && /^https:\/\/www\.google\.com\//.test(link) ? link : place ? "https://www.google.com/maps/place/?q=place_id:" + encodeURIComponent(place) : null);

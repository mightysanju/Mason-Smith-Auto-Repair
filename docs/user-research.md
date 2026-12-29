# Mason Smith Auto Repair: user research

Prepared 28 December 2026. **Status: desk research only. No customers or shop staff have been interviewed yet.** Findings below are evidence-backed starting assumptions; the interview plan at the end is how to confirm them.

## What we looked at

| Source | What it told us |
|---|---|
| Google listing | 4.9 stars, 36 reviews. Mon–Fri 7:30 AM–5 PM, closed weekends. Topics Google extracts from reviews: tires (7), auto maintenance (4), mechanic (4), honest work (3), truck (3), family-owned (2) |
| Current site, msautorepair.com | Three pages: home, tires, services. Prices and tire stock are published. The only action is a quote form; there is no booking. It says 8:00–5:00, which **conflicts with Google** |
| Industry surveys | Mostly run by vendors, so read the direction rather than the exact numbers |

## Who we are designing for

**1. "Something's wrong" driver.** Has a noise, a light or a leak and does not know the name of the repair. Wants to know when they can be seen and what it costs to find out.
**2. Planned-maintenance regular.** Needs oil, tires or rotation. Knows what they want and wants to be done in a minute.
**3. Traveller passing through.** One Google reviewer was on the road with a trailer problem and rang around town until someone would look at it. Needs the phone number and today's openings immediately.
**4. The owner, Mason.** Works with his hands, probably reads email on a phone, and has no time to learn a dashboard.

## Findings and what they changed

| # | Finding | Evidence | Design decision |
|---|---|---|---|
| 1 | Price clarity earns more trust than reviews do | Survey: clear pricing and estimates 77%, positive reviews 56% [1]. Reviewers mention being shown the problem and quoted first | Every price is public, "before tax" is stated, and diagnosis has its own price |
| 2 | People still ring independents | About 10% of independent-shop customers book online, against 26% at dealers [2] | Phone number is always visible. Admin can add a phone booking so the online calendar stays true |
| 3 | Drivers know the symptom, not the repair | Four of the shop's own services are symptoms: engine light, leak, noise, suspension | The 3D wheel lets people point at the part. Diagnosis is a bookable service |
| 4 | Explaining the estimate is where shops lose people | Named the likeliest failure point by 30%; scheduling by 15% [1] | Enquiries and booking notes are one conversation, kept in one thread |
| 5 | Tires are the shop's best-known strength | Most-mentioned review topic, and stock is already listed | Tire stock has its own section with the fits-these-cars list |
| 6 | The owner lives in email | Quote form goes to email today | Reply from the inbox or from admin. Both land in the same thread |

## Jobs to be done

- When my car does something odd, I want to know **when someone can look at it and what that costs**, so I can plan my day.
- When plans change, I want to **move my appointment without phoning**.
- When a customer writes in, I want to **answer from wherever I am**, so I do not lose the job.
- When we close for a holiday, I want to **say so once**, so nobody books it.

## Priorities

| | Low effort | High effort |
|---|---|---|
| **High impact** | Public prices, holiday closures, banners, calendar links | Live slots, move and notify, email-thread sync |
| **Lower impact** | On-site reviews | Photo upload on enquiries, SMS reminders *(later)* |

## Next: validate with real people

**Objectives.** Can a first-time visitor book in under two minutes? Do people read the slot as a drop-off time or a wait time? Will the owner really use the calendar?

**Method.** Five or six moderated usability sessions of 30 minutes, plus one 45-minute session with the owner in the shop. About two weeks. Recruit two recent customers, two people who have never been, and one or two aged 60 or over.

### Customer interview guide

1. **Warm-up (3 min).** What do you drive? Who normally looks after it?
2. **Last repair (7 min).** Tell me about the last time something went wrong. How did you pick the shop? What nearly put you off?
3. **Tasks (15 min).** Think aloud, no help.
   - Your brakes are grinding. Get it looked at this week.
   - Something came up. Move it to another day.
   - Find out whether they have tires for your car.
4. **Reaction (3 min).** What did you expect to happen at the time you picked? Was anything missing before you would trust it?
5. **Wrap-up (2 min).** Would you have phoned instead? Why?

### Owner interview guide

- Walk me through yesterday, from the first car to the last.
- How many cars can you start at the same time? *(sets "cars per slot")*
- Which jobs do not fit in an hour?
- Show me how you handled the last three quote requests.
- Task: a customer rings to move Tuesday to Thursday. Do it.
- Task: close the shop for a day next month.

**Measures.** Task success, time to book (target under 2 min), wrong turns, and one ease rating from 1 to 7 per task.

## Questions only the owner can answer

1. Is opening time 7:30 or 8:00? The prototype uses 7:30, from Google.
2. How many cars per slot? The prototype assumes one.
3. Which holidays do you close? The prototype assumes six major US holidays.

## Sources

[1] [Motor: shop communication survey](https://www.motor.com/2026/08/automotive-service-shop-communication-survey/) ·
[2] [CDK survey, reported by CBT News](https://www.cbtnews.com/dealers-face-pressure-from-independent-shops/) and [Ratchet+Wrench](https://www.ratchetandwrench.com/site-placement/latest-news/news/55237413/survey-dealerships-narrow-gap-while-independent-shops-maintain-lead-in-customer-satisfaction) ·
[Meineke transparency study](https://www.aftermarketnews.com/meineke-study-70-percent-say-transparency-is-very-important-when-picking-a-repair-shop/) ·
[Google listing](https://maps.app.goo.gl/VwzX3hJfeezDxYWz7) · [Current site](https://msautorepair.com/)

Survey figures were read from search summaries, not the full reports. Check the originals before quoting them.

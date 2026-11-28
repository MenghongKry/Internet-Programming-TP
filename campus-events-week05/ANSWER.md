## 1. Refreshing on /events/2

There is no real file called /events/2. `Vite` sends `index.html`, and Vue Router then shows the right page. A production server must also send `index.html` for any unknown path, or refreshing gives a 404.

## 2. Can a student still create an event?

Yes, they can. When a student creating an event: the guard only hides the page in the browser. A student can still send the request with curl. Only the server can really block it, by checking the user's role.

## 3. Why watch the `id` with `immediate: true` and not only `onMounted`?
When going from event 2 to event 3 reuses the same page. `onMounted` only runs once, so the old event stays. `watch` runs every time the `id` changes, and immediate: true makes it run the first time too.

## 4. Why `storeToRefs(store)` and not `const { events } = store`?
`const { events } = store` copies the value once, so the page never updates. `storeToRefs` keeps it connected to the store, so new data shows up.

## 5. What if the PATCH fails after the POST worked?

If the second one fails, the booking is saved but the seat count isn't updated, so seats get double-booked. The fix: the server does both in one transaction, so either both changes are saved or neither is.


## Question: why must `"/events/new"` come before `"/events/:id"` if `:id` had no `(\\d+)`?
If `:id` had no `(\\d+)`, it will accept more than just number. Example: Number, Alphabet, ...etc.

## Question: what goes wrong if step 2 succeeds and step 3 fails? (We fix this properly in week 7.)
We will get overbooking and duplicate booking.
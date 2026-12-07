**1.** Yes. Idempotent means repeating a request leaves the server in the same state as sending it once. After the first DELETE the event is gone, and the second call changes nothing, so the 404 only reports that the event no longer exists.

**2.** The browser blocks it, because port 5173 and port 3000 are different origins and the API sends no `Access-Control-Allow-Origin` header. The server still sends the response, and curl is not a browser, so it doesn't apply this rule.

**3.** Nest's dependency injection container creates it once at startup, because it is listed in the module's `providers`. That one instance (a singleton) is shared by everything that injects it, such as `EventsController` and `BookingsService`.

**4.** `forbidNonWhitelisted: true` in the `ValidationPipe` in `setup.ts` refuses it with a 400, because `booked` is not in `CreateEventDto`. Without it, `whitelist: true` would still strip `booked` without an error, and the event would start with `booked: 0`.

**5.** Business rules belong in the service, so every caller is checked in one place, and the controller only handles HTTP. A check only in the Vue form can be skipped by calling the API directly, for example with curl.
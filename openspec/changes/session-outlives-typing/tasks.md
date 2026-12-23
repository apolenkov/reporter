## 1. Contract

- [x] 1.1 Rewrite the change for the reduced scope and validate it

## 2. API

- [x] 2.1 `auth_time` and `sid` in the token and a strict reader for them
- [x] 2.2 Sign-out ends the renewal of its sign-in, also when Redis is down
- [x] 2.3 `POST /auth/renew` with a test for every refusal and for the end of the sign-in
- [x] 2.4 A request limit of its own and an audit record
- [x] 2.5 A sign-in lasts one hour, set by one constant; renewal does not move its end

## 3. Web

- [x] 3.1 Renewal on opening and on activity, one for all tabs
- [x] 3.2 The warning five minutes before the end, in Russian and English

## 4. Checks

- [x] 4.1 Tests of the changed files, types, ESLint and Prettier
- [ ] 4.2 Full run and browser acceptance on the assembled tree

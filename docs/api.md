# API

All paths start with `/api`. Everything except `/api/auth` needs the header `Authorization: Bearer <access token>`.

Each visitor can sign up, log in or start as a guest 10 times a minute. Kong also stops floods: every copy of it allows 120 requests a minute for each visitor.

## Login

| Method and path | What it does |
|---|---|
| `POST /auth/signup` | Create an account with `username` and `password` |
| `POST /auth/login` | Log in |
| `POST /auth/guest` | Start as a guest. The account is deleted after 24 hours |
| `POST /auth/refresh` | Get a new access token with the cookie |
| `POST /auth/logout` | End this login |

The first three return an access token for 15 minutes and set the cookie.

## Quizzes

| Method and path | What it does |
|---|---|
| `GET /quizzes` | My quizzes, the ready-made ones, and how many AI quizzes are left today |
| `POST /quizzes/from-topic` | Make a quiz about a `topic` |
| `POST /quizzes/from-notes` | Make a quiz from `text` or a `pdf` (base64). `focus` says what to ask about |
| `POST /quizzes/practice` | Make a progress test on a `topic` I was tested on before |
| `GET /quizzes/:id` | One quiz, without questions. The owner of a shared quiz also gets the leaderboard and how hard each question was |
| `DELETE /quizzes/:id` | Delete my quiz. Results stay |
| `POST /quizzes/:id/share` | Create the link, or get the one that exists |
| `DELETE /quizzes/:id/share` | Stop the link |

New quizzes from a topic or notes also take `difficulty` (`EASY`, `MEDIUM` or `HARD`), `count` (3 to 10) and `minutes` (1 to 60, or leave it out for no limit).

## Taking a quiz

| Method and path | What it does |
|---|---|
| `POST /quizzes/:id/attempts` | Start, or continue where I was |
| `GET /shared/:code` | A shared quiz and its leaderboard |
| `POST /shared/:code/attempts` | Start a shared quiz |
| `GET /attempts/:id` | The questions, my answers and the deadline. The right answers come only after it is finished |
| `PUT /attempts/:id/answers` | Save answers: `{ "answers": { "<question id>": 2 } }` |
| `GET /attempts/:id/questions/:questionId/hint` | A hint |
| `POST /attempts/:id/finish` | Hand in and get the result |

## Results

| Method and path | What it does |
|---|---|
| `GET /attempts` | My finished quizzes, newest first. Options: `limit`, `before` |
| `GET /progress` | Average score, last 20 scores, and the status of each topic |

## Errors

Errors have a `message` written for people, such as `{ "message": "The time is up, so this answer was not saved" }`. Input errors also name the `field`.

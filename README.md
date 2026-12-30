# AI Quizzer

**[Try it live](https://ai-quizzer-teal.vercel.app)**, no account needed.

Turn your notes, a PDF or any topic into a quiz, take it against the clock, and see which topics you have mastered and which need work.

- **AI quizzes** from a topic, notes or a PDF. Every answer from your notes shows where it came from
- **Timed quizzes** that hand themselves in when the time is up
- **Progress by topic**, and progress tests that ask again about what you got wrong
- **Sharing by link**, with or without an account, a leaderboard, and the hardest questions for the owner

## How it works

![The browser loads the web app. Kong checks every request and is the only way to the login and quiz services. The quiz service asks the AI service, which asks Groq. Accounts and quizzes are in two separate MongoDB databases.](docs/architecture.png)

| Part | Job |
|---|---|
| **gateway** | The only way to the services. Checks the login token, limits requests per visitor and limits password guessing |
| **auth-service** | Sign-up, login, logout, and guest accounts that delete themselves after a day |
| **quiz-service** | Quizzes, the clock, scores, progress, sharing and daily AI limits. Correct answers never leave it before a quiz is handed in |
| **ai-service** | Reads notes and PDFs, finds the parts that matter and asks the AI for questions. Not reachable from outside |
| **client** | The web app |

**Quiz from your notes (RAG).** Long notes don't fit into one request to a free AI plan. LangChain splits them into small sections, a small language model turns each into a vector, and FAISS finds the ones closest in meaning to what you want to be asked about. Only those go to the AI. The AI answers with the number of a section, so the quote you see is always copied from your notes and never made up.

**The clock.** Starting a quiz saves an attempt with a deadline in the database. The server refuses answers after it, so changing the clock on the PC or reloading doesn't help. A unique index allows only one open attempt per person and quiz, so a second tab can't restart the time. Nothing has to run in the background: a late attempt is closed and scored when someone next looks at it.

**Progress.** Each question belongs to a topic. The last 10 answers of a topic decide its status: under half right needs work, and at least 8 of 10 is mastered, with 5 answers as the minimum. Because old answers drop out, early mistakes don't count forever. The AI gets the topic names a user already has, so "Joins" and "SQL joins" don't become two topics.

**Sharing.** The link has a random code of 72 bits. The leaderboard counts everyone's first try, because after that they have seen the answers.

**Login.** The auth service signs tokens with a private key. Kong and the quiz service only have the public key, so they can check a login but never create one.

**Online.** `vercel.json` runs the same five parts on Vercel, with a database at MongoDB Atlas (`ATLAS_URL`). Only the web app and Kong get requests from outside. One difference to Docker: Vercel shares environment variables between all services of a project, so there the private login key isn't limited to the login service.

**When the AI fails.** Its answers must fit a strict format and are checked again. If one model is busy or gives a bad answer, a second one tries. If both fail, the user is told, and it doesn't count towards their daily limit.

## Run it

You need [Docker](https://www.docker.com/) and Node.js 24.

```bash
npm run setup   # creates .env with new random keys
npm start       # http://localhost:8000
```

For AI quizzes, add a free key from [console.groq.com](https://console.groq.com/keys) to `.env`. Everything else works without it.

To work on the web app, keep that running and start `npm run dev` in `client`.

## Test it

```bash
node scripts/check-gateway.mjs                      # the running app, through Kong
docker build --target test ai-service               # AI service, no key needed

docker run -d --rm -p 27018:27017 mongo:8           # a throwaway database for the other two
npm test --prefix auth-service
npm test --prefix quiz-service
```

## Future scope

- Limit how many people can take a shared quiz
- Share a quiz only with chosen people

# AI Quizzer

Reading your notes again feels like learning. Being asked about them shows what you really know. AI Quizzer turns your notes, a PDF or any topic into a quiz, and keeps track of what you have mastered.

**[Try it live](https://ai-quizzer-teal.vercel.app)**. Click **Try it without an account** and start right away.

![Home screen: choose a topic, notes or a PDF, then difficulty, length and time limit](docs/home.png)

<p>
  <img src="docs/question.png" width="32%" alt="A question with four answers and a running clock">
  <img src="docs/result.png" width="32%" alt="A result with the explanation and the matching part of the user's notes">
  <img src="docs/progress-screen.png" width="32%" alt="Progress with the average score, the last scores and topics that need work">
</p>

## What you can do

- **Make a quiz** from a topic, your notes or a PDF. Pick how hard, how long and how much time.
- **See where an answer comes from.** Quizzes from notes show you the exact part of your notes.
- **Race the clock.** When the time is up, the quiz hands itself in.
- **Know your weak spots.** Every question belongs to a topic, and you see which ones need work.
- **Take a progress test** that asks again, in new words, about what you got wrong.
- **Share a quiz by link.** Friends can take it with or without an account. There is a leaderboard, and you see which questions were hardest.

### Good to know

- **Guests** can make 2 AI quizzes a day, and people with an account 10. Ready-made quizzes have no limit.
- **A guest account is deleted after 24 hours**, with everything in it.
- **Your notes** are not stored as a whole. Parts of them are sent to Groq, the company that runs the AI, and the parts that questions came from are saved with your quiz. Don't use secret documents.
- **The AI can be wrong.** Check important facts.
- **PDFs** can have up to 150 pages and 3 MB. Scanned pages don't work, because they are pictures and not text.

## Run it on your PC

You need [Docker](https://www.docker.com/) and Node.js 24.

```bash
npm run setup   # creates .env with new random keys
npm start       # then open http://localhost:8000
```

To make AI quizzes, get a free key from [console.groq.com](https://console.groq.com/keys) and add it to `.env` as `GROQ_API_KEY`. Everything else works without it.

Want to change the web app? Keep that running and start `npm run dev` in `client`.

## How it works

![You open the web app. It asks Kong, the only way in. Kong passes requests to the login service or the quiz service, each with its own database. Only the quiz service can call the AI service, which asks Groq.](docs/architecture.svg)

The app is split into small services, and each one has a single job. If the AI service is down, you can still log in, take ready-made quizzes and see your progress.

| Part | Its job | Built with |
|---|---|---|
| `client` | All the screens | React 19, TypeScript, Tailwind CSS 4, shadcn/ui, TanStack Query |
| `gateway` | The front door: checks logins and limits requests | Kong |
| `auth-service` | Accounts, guests and logins | Node.js 24, Express 5, Mongoose |
| `quiz-service` | Quizzes, the clock, scores, progress and sharing | Node.js 24, Express 5, Mongoose |
| `ai-service` | Reads notes and asks the AI for questions | Python, Flask, LangChain, FAISS, Groq |

### From notes to questions

![Your notes are cut into sections. The ones closest to your question go to the AI. It writes questions and names the section each came from. The quote is copied from that section.](docs/notes-to-quiz.svg)

A whole PDF is too much for one request to a free AI plan, so the app first finds the parts that matter. This is called RAG (retrieval-augmented generation):

1. LangChain cuts the notes into short sections.
2. A small language model turns each section into a list of numbers that stands for its meaning.
3. FAISS finds the sections whose meaning is closest to what you want to be asked about. If you don't say, the app takes sections spread over all your notes.

AIs sometimes make up quotes. This one never gets the chance: it only gives the number of a section, and our own code copies the text.

If a model is busy, gives a broken answer or refuses, a second one tries. If that fails too, you are told, and it doesn't use up one of your quizzes for the day.

### The clock

![A five minute quiz. Reloading or losing the connection doesn't stop the clock. Answers count until the end plus two seconds, then they are refused.](docs/clock.svg)

The server keeps the time, so changing the clock on your PC doesn't help. Opening the quiz in a second tab doesn't either: the database allows only one open try per person and quiz.

The right answers stay on the server until you hand in. You won't find them with the browser's developer tools.

### Progress

![The last ten answers decide. Three of ten needs work and gets easy questions, six of ten is learning and gets medium ones, nine of ten is mastered and gets hard ones.](docs/progress.svg)

Only the last 10 answers of a topic count, so early mistakes are forgiven. A topic is mastered when at least 80% of them are right, and you have answered at least 5.

The AI is told which topics you already have. Otherwise "Joins" and "SQL joins" would turn into two.

### Login

![The login service signs a token with a private key. Kong and the quiz service check it with the public key. A cookie gets a new token every 15 minutes.](docs/login.svg)

The token is kept in memory, and the cookie can't be read by scripts on the page. Passwords and cookies are stored only as hashes.

Each visitor gets 10 login attempts a minute. The login service counts them in the database, because online many copies of Kong can run at once, and each one would only count its own.

### What is stored

![The auth database has users and sessions. The quiz database has quizzes, attempts and daily AI use.](docs/data.svg)

The two services never look into each other's database. The quiz service only learns your id and name, from the login token.

All endpoints are listed in [docs/api.md](docs/api.md).

## Tests

```bash
node scripts/check-gateway.mjs            # the running app, through Kong
docker build --target test ai-service     # the AI service, no key needed

docker run -d --rm -p 27018:27017 mongo:8 # a throwaway database for the other two
npm test --prefix auth-service
npm test --prefix quiz-service
```

## Put it online

The live version runs on Vercel, with the database at MongoDB Atlas. `vercel.json` describes all five parts. Set `JWT_PRIVATE_KEY`, `JWT_PUBLIC_KEY`, `GROQ_API_KEY` and `ATLAS_URL` in the Vercel project.

## Known limits

- On Vercel, all services of a project share their settings. The login service is the only one that uses the private key, but there it isn't the only one that could read it. With Docker it is.
- On the free plan, services go to sleep when nobody is there. The first visit after that can be slow.
- Free AI plans have limits too, so all users together can make 60 AI quizzes a day.

## Future scope

- Limit how many people can take a shared quiz
- Share a quiz only with chosen people

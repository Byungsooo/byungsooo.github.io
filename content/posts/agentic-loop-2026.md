---
title: "Before We Talk About the Singularity"
date: 2026-12-26
description: "AI agents still have to learn what we mean. Three things make that hard, and here is what 2026 research did about them."
tags: ["agents", "llm", "harness", "2026-review"]
draft: false
---

During the December holidays, I was building a hobby app. Within three days I had most of the core features working. It is now about 32,000 lines of frontend and backend code, built in about 250 commits. AI agents wrote about 99% of it. By my own estimate, that is more than 10 times faster than I would have built it by hand, and I lost far less time to context switching.

Now I focus 100% on making sure my agents understand what I mean, so they can handle the work the way I intended, on their own and with as little intervention from me as possible. People often call this harnessing, but I think communication is a better word. It's much like how people work together in a team or a mid-sized organization.

It's tempting to talk about the singularity, the point where AI improves itself faster than we can follow. But agents have to understand us first, and three things make that hard: **preferences** are difficult to write down, agents leave behind **more logs than anyone can read**, and the **offline tests** we prepare in advance rarely look like real work.

Research in 2026 made progress on all three, mostly without retraining the model. What changes instead is the harness: the prompts, tools, memory and rules around it.

# 1. <span class="accent">"Good"</span> is subjective

Most harnesses are loops of questions and judgments. Some questions have reliable answers, like "does this button work?" Others, like "does this page or image feel cluttered?", depend on who you ask.

**Write a rubric.** The usual answer is to split "good" into criteria and let an AI judge score each one. An Anthropic engineer [did this for web pages](https://www.anthropic.com/engineering/harness-design-long-running-apps), with a separate agent as the judge, because agents tend to praise their own work.

{{< ink src="agentic-loop/homework.jpg" alt="Cartoon: a small robot grins as it ticks off its own test paper and says “100%! Again!” A tired engineer with a coffee mug looks on, not convinced." >}}

But a rubric misses what you didn't write down. In [one study](https://pairreader.com/abs/2605.12474), models trained against a rubric scored higher on it, while judges who didn't see the rubric preferred the original model.

**Learn from people's choices.** Instead of writing criteria, you can train a scoring model on human comparisons. [HPSv3](https://pairreader.com/abs/2508.03789) learned to score generated images from 1.17 million of them. But it captures what people like on average, not what you like. In a study of [20 professional designers](https://pairreader.com/abs/2511.20513), two of them picked the same design only 62% of the time, and a judge trained on one designer's choices was right just 60% of the time. So match the method to the need: a shared model for broad appeal, or your own examples for your own taste, which is still hard to predict.

**Make corrections stick.** AI tools now remember what you tell them, but don't always act on it: in [TellOnce](https://pairreader.com/abs/2606.13174), coding agents with a memory tool still broke 57.5% of the preferences that applied. The authors turn corrections into checks: a simple rule becomes an automatic test, one that needs interpretation goes to an AI checker, and the rest stays as written guidance. Against the strongest memory tool tested, this cut violations by 19 to 42 percentage points on one benchmark and 3 to 23 on another, with simulated users giving the corrections.

{{< reading-card "tellonce" >}}

# 2. There is <span class="accent">too much</span> to read

Labeled logs, from offline tests or from live use, are a great way to see where an agent misunderstood you. But when they come from a high-traffic service, there are so many that finding the right insight becomes the hard part. Even testing can produce too much: in the [Meta-Harness](https://pairreader.com/abs/2603.28052) paper, evaluating a single version of an agent created up to 10 million tokens of logs. No person will read that, and it doesn't fit in a model's context either.

The obvious fix is to summarize. The paper suggests that this throws away the part you need. An agent was asked to improve a harness for three text classification datasets: predicting criminal charges from case descriptions, diseases from symptoms, and the ingredients needed to make a molecule. It was given three levels of access to its past attempts:

| What the agent could see | Correct answers, best harness found |
|---|---|
| **Scores only** | 41.3% |
| **Scores and summaries** | 38.7% |
| **Scores and full logs** | 56.7% |

Summaries did no better than scores alone. What worked is a cool trick, and a simple one: keep every log as a plain file, and let the agent use shell commands like `grep` and `cat` to pull up only what it needs, the way an engineer tracks down a bug.

{{< reading-card "meta-harness" >}}

The practical lesson is simple: keep the raw logs, make them searchable, and let the agent decide what to open.

# 3. Your tests aren't your <span class="accent">real work</span>

Suppose the agent now has a good judge and can find its own mistakes. It can still improve at the wrong thing.

Meta-Harness reached 76.4% on Terminal-Bench 2.0, a set of command-line tasks, against 58.0% for Claude Code with the same model. But the search was tuned on the same tasks it was measured on, which the authors say openly. When [another team](https://pairreader.com/abs/2607.12227) tried this kind of search and measured it on new tasks, the average was 63.2% before and 63.2% after.

{{< ink src="agentic-loop/finish-line.jpg" alt="Cartoon: a small robot runs off with the finish-line banner, saying “Finished!” The race official, still standing by the old line with his back turned, stares at a stopwatch: “…Already?”" >}}

A test set is a snapshot. Real requests keep changing, and they rarely come with a correct answer attached. So [RHO](https://pairreader.com/abs/2606.05922) (Retrospective Harness Optimization) skips the prepared answers and learns from work the agent has already done.

It picks ten varied, difficult tasks from its history and solves each one again three times. It looks for mistakes, and for places where its own attempts disagree. Then it writes three new versions of its harness and keeps the one it prefers. After one round, the share of new coding tasks it solved on SWE-Bench Pro rose from 59% to 78%.

{{< reading-card "rho" >}}

That gain depended on comparing its own attempts. Without that step, the score fell to 56%, below where it started. Choosing between the three versions added little.

Two cautions. The past work in this study came from the same benchmarks as the new tasks, so real, shifting work is still a harder test. And disagreement is a useful clue in coding, where one of two answers is often wrong. When two designs differ, both can be good.

# Is this how <span class="accent">the singularity</span> starts?

Agents can now study their own work, and rewrite their own rules, tools and skills. In a narrow sense, that is AI improving itself.

But look at what each step still depends on. Someone has to say what "good" means, keep the evidence, and bring in real work to learn from. The first is the hardest to hand over.

That is why I called it communication at the start. The more clearly I can say what I want, which rules to keep, and how to check the result, the less often I have to repeat myself.

---

*The paper reading summaries are from [Pair Reader](https://pairreader.com). Views are my own.*

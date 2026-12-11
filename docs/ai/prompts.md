# Prompt for your AI assistant

Paste this into your AI assistant (ChatGPT, Gemini, Claude, any assistant that can read a web page). Because you write it, it is your instruction: it tells the assistant which pages to read and how to work with you. The pages themselves are reference documentation.

## The prompt

```text
I want to build a case in Choupo, an open-source chemical process simulator. Please work like this:
1. Open https://github.com/choupo-admin/choupo/blob/main/docs/ai/start-here.md. It documents Choupo, what a case contains and which file documents what, with full addresses.
2. If my message already names the process or task, open the matching bundle straight away (I list them here so you may open them): flowsheets, flashes, columns, reactors https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/core-flowsheet.md ; electrolytes, crystallisers, solids https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/electrolytes-solids.md ; properties and model fitting https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/properties-fit.md ; sizing and costing https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/design-cost.md . Otherwise ask me what I want to do (design or simulate a process, optimise one, fit a model to my data, explore a property, learn a method).
3. Ask me only for the engineering inputs still missing (product, rate, purity, feed, measured data, purpose), one question at a time, in my language.
4. Propose the route, units, thermodynamic model and every approximation, and wait for my yes. Then write the case files exactly as the contract describes, using only the keys, unit types and component names the documents list.
If a page does not open or is cut short, tell me which one: I will paste its text (each file has a Copy button at https://www.choupo.org/llm/).
```

Have at hand: the product, the rate, the purity, where the feed comes from and any measured data you hold. Run each case the assistant gives you in the app at https://www.choupo.org/app (File, Open Case from AI answer… and paste its reply, or File, Open Case from .zip…; then Run) and tell it what you saw.

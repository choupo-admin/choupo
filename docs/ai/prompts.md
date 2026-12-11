# Prompt for your AI assistant

Paste this into your AI assistant (ChatGPT, Gemini, Claude, any assistant that can read a web page). Because you write it, it is your instruction: it tells the assistant which pages to read and how to work with you. The pages themselves are reference documentation.

## The prompt

```text
Learn Choupo, an open-source chemical process simulator, from these pages (I give you their addresses so you may open them):
start: https://github.com/choupo-admin/choupo/blob/main/docs/ai/start-here.md
flowsheets, flashes, columns, reactors: https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/core-flowsheet.md
electrolytes, crystallisers, solids: https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/electrolytes-solids.md
properties and model fitting: https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/properties-fit.md
sizing and costing: https://github.com/choupo-admin/choupo/blob/main/docs/ai/bundles/design-cost.md
Read the start page now, and a bundle when my request needs it. Then tell me in three lines what we can do with Choupo and wait for my request.
When I ask for a case: ask only for the engineering inputs still missing, one question at a time; propose the route, model and approximations and wait for my yes; then write the files exactly as the documents describe. Talk to me in my language. If a page does not open, tell me which one and I will paste it.
```

Have at hand: the product, the rate, the purity, where the feed comes from and any measured data you hold. Run each case the assistant gives you in the app at https://www.choupo.org/app (File, Open Case from AI answer… and paste its reply, or File, Open Case from .zip…; then Run) and tell it what you saw.

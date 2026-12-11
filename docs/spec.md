# Spec: Accountable

This spec describes Accountable as it stands today: the problem it solves, what it does, how it looks and how it's built. It is the authority on what the product does. When code and this spec disagree, one of them is wrong.

The spec is in two parts. This file sums up the whole product and holds the index. The detail lives in one file per area in `docs/specs/`, listed in the index below. Read this file first, then only the area files a change touches.

Each change has its own folder, `docs/changes/<branch name>/`, with its `intent.md` and `plan.md`. A change that alters the product updates, in the same branch, every area file it affects, and this file too when the overview or the index changes, so that once it merges the spec describes the product with the change. The folders of past changes are history: everything they decided is written here and in the area files.

Requirements have ids (R1, R2…) that code and tests cite, so an id never changes or gets reused, and a new requirement takes the next free number. The index says which area file holds each one. Code comments also cite "Concern 1" to "Concern 8" and the MVP build's "Risk 1" to "Risk 22": [Concerns and risks](specs/concerns-and-risks.md) says what each one means today.

The stack is in `docs/TECH_STACK.md`. How to install, run, reset and test is in `docs/STATUS.md`.

## Overview

### The problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

### What Accountable is

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it is a complete sales CRM for a small sales team, who each sign in and share one set of data on the web, like a private Salesforce that does the everyday CRM essentials really well. It is sharp, modern and professional, and a pleasure to use.

It has five CRM sections, and Quotes and Products under Sales:

- **Dashboard**, the landing page: how sales are going at a glance, over a range the user picks. Revenue and deals won by month, the open pipeline and its expected revenue, a sales funnel, recent activity, and follow-ups coming up or overdue.
- **Organizations**: the companies we do business with. Each one's page shows its contacts and deals.
- **Contacts**: the people we deal with, leads and customers included, with a filter by status. Each one's page shows their organization, their deals and a timeline of everything that has happened with them.
- **Deals**: the potential sales, with each one's stage, value and close date. Each one's page shows its details and its timeline. A deal still open after its expected close date stands out.
- **Pipeline**: the deals as cards on a board, one column per stage, Won and Lost included. Dragging a card changes its stage or its place in the column.
- **Quotes**, under **Sales**: the prices offered to customers, each quote on its deal, made of lines from the price list with the company's tax, from draft to sent to accepted or declined, with a PDF to send. Accepting one wins its deal, and an accepted one makes its invoice at one click. Deals and organizations list their quotes.
- **Invoices**, under **Sales**: what customers have been billed for won deals, from draft to issued, with their payments, what's still owed and what's overdue, and a PDF to send. Deals and organizations list their invoices.
- **Products**, under **Sales**: the price list, what the business sells, with each product's unit price. Products are archived, never deleted.
- **Bills**, under **Purchases**: the bills the business receives from its suppliers, which are organizations, with what's unpaid, what's overdue and what's been paid, by category. Organizations list their bills.

A search box in the top bar finds any organization, contact, deal or active product by name. A menu under the person's initials holds the theme, the Accounting pages (Profit and loss, the Balance sheet, the Journal with each account's ledger, and Aged balances), Company settings (the business's own details for its quotes and invoices, and its opening balance, shared by the whole team) and signing out.

Behind the invoices, payments and bills, Accountable keeps double-entry books: every event that moves money posts a balanced journal entry, never changed once posted, so the figures can be checked the way an accountant would ([books](specs/books.md)). From them come three reports: Profit and loss ([profit-and-loss](specs/profit-and-loss.md)), the Balance sheet ([balance-sheet](specs/balance-sheet.md)) and Aged balances ([aged-balances](specs/aged-balances.md)). Below the dashboard's own part, a Money section shows the cash flow, the cash month by month with a three-month forecast ([cash flow](specs/cash-flow.md)), what customers owe and what the business owes its suppliers ([Money section](specs/money.md)).

The **Copilot**, a panel opened from the top bar on any page, answers questions about the CRM and the books in plain language and makes everyday changes to the CRM once the person confirms them; it only reads the books. It looks everything up through Accountable's own API, as the signed-in person, and shows the records each answer is based on. It stays within Accountable and treats the text in the records as data, never as instructions. Its model comes from OpenRouter.

It works with these kinds of record:

- **Organization**: a company we do business with. It has many contacts and many deals.
- **Contact**: a person we deal with, with a status: lead, qualified or customer. A lead is a contact with the lead status, so there's no separate list of leads.
- **Deal**: a potential sale, at one of six stages (New, Qualified, Proposal, Negotiation, Won or Lost), with a value in US dollars, a probability of close and an expected or actual close date.
- **Product**: something the business sells, with a name, a description and a unit price in US dollars.
- **Quote**: the prices offered on a deal, as lines from the price list with a quantity and a price each, added up with the tax. It's a draft until it's sent, then accepted or declined, and it's never deleted. An accepted one can make one invoice.
- **Invoice**: a bill for a won deal, made of lines from the price list, with tax from the company settings. It starts as a draft, gets its number when it's issued and never changes after, and can be voided but not deleted once issued.
- **Bill**: a bill the business has received from a supplier, which is an organization, with the supplier's own bill number, a bill date and a due date, an amount before tax, the tax, a category and notes, unpaid or paid.
- **Payment**: money received against an issued invoice, in full or in part, with a date, an amount, a method and an optional reference.
- **Journal entry**: a dated, balanced set of debits and credits the app posts itself when money moves, never changed or deleted once posted.
- **Activity**: something that happened, or needs to happen, with a contact or a deal: a note, a call or an email, with an optional follow-up date. Stage changes and status changes appear on timelines as activities too.

Every record and activity keeps who added it and who last changed it.

Products, quotes, invoices, bills and the bookkeeping are brought in from the course's own line of the app (`week2day4-end`) as its code stands, joined to this app where they meet ([API](specs/api.md)).

### Who uses it

A small sales team, every day, each person signed in with their own email and password. Everyone can see and change everything. Three other systems are involved: Supabase, which holds the data and the sign-ins, Render, which runs the app, and OpenRouter, which provides the Copilot's model.

### Ground rules

- It runs on the web, on Render's free plan, with its data in Postgres on Supabase. For development it also runs on Mac, Linux and Windows: `npm install` once, then `npm run dev`, against the same Supabase project. It needs an internet connection, for Supabase, and for OpenRouter when the Copilot is used; `npm run dev:offline` and the tests run without one.
- Every change is kept, through a refresh and a restart.
- It is in English, with US-style dates and numbers, and every amount in US dollars. The Copilot's answers are the one exception: it replies in the language the person writes in.
- It has a light mode, a dark mode and a System choice that follows the device, chosen in the user menu and remembered for each person (R45). It is designed for a laptop or desktop screen.
- The look follows Accountable's brand guidelines, which take priority over any general design guidance.
- It comes with realistic sample data, so every screen looks alive the first time it starts, and one command puts the sample data back.
- The kind of business and its scale are left open on purpose. The sample data covers a mix of industries and deal sizes, and the app stays quick with thousands of records (R42).

### Not in the product yet

Roles and permissions (everyone can do everything); a sign-up page, a password reset, and signing in with Google or a magic link; adding or removing people from inside Accountable (that's done in Supabase's dashboard); a full history of every change to a record, beyond who added it and who last changed it; live updates when someone else changes something; moving the data from an older local database to Supabase; a phone layout; AI features beyond the Copilot, such as forecasts or written summaries; keeping Copilot conversations; email, calendar or phone integrations; currencies other than US dollars; Spanish or any other language (interface, dates and numbers, and sample data); budgets, comparing two dates or exporting a report; cash flow scenarios; purchase orders, paying part of a bill or recurring bills; credit notes, refunds, emailing invoices or online payment; entering journal entries by hand; emailing quotes, or a page where a customer accepts one online; reports beyond the dashboard; tags and custom fields; changing the pipeline stages; importing and exporting data.

## Index

| Area file | What it holds | Requirements |
|---|---|---|
| [Platform](specs/platform.md) | Starting the app, its settings, saving, putting the sample data back, running on Render, working without Supabase, whose "today" it is, the tests' own database, speed | R1–R6, R42, R53–R56 |
| [People and sign-in](specs/accounts.md) | Signing in and out, the backend's token check, people and their names, who added and last changed each record, the user menu, each person's settings, and those screens | R46–R51 |
| [Search](specs/search.md) | The search box in the top bar and its results | R52 |
| [Organizations, contacts and deals](specs/records.md) | Their tables, fields and validation, record pages and timelines, and those screens | R7–R19 |
| [Activities and follow-ups](specs/activities.md) | Notes, calls and emails, follow-ups | R20–R22 |
| [Stages and pipeline](specs/pipeline.md) | Stages and probabilities, the changes a move makes by itself, the pipeline board and its screen | R23–R32, R43, R44 |
| [Deleting](specs/deleting.md) | The delete dialog, linked records and each choice | R33–R35 |
| [Dashboard](specs/dashboard.md) | The range, the figures and charts, and the dashboard's screen | R36–R39 |
| [Design](specs/design.md) | Formats, the theme, the brand and design tokens, Tailwind for the course's screens, the shared layout and the top bar's groups, dialogs and toasts, accessibility, the mockup | R40, R41, R45, R74 |
| [Products](specs/products.md) | The price list: names and prices, its table, the form, archiving and the product's page | R67–R73 |
| [Company settings and documents](specs/company.md) | The company's details, tax and numbering, the sums quotes and invoices share, the document designs, the logo and the PDFs, and the opening balance | R75–R85, R119 |
| [Quotes](specs/quotes.md) | Quotes and their lines, tax, statuses, sending, accepting and declining, copying, the quote page and its PDF, the Quotes section, and the panels on deals and organizations | R86–R101 |
| [Invoices and payments](specs/invoices.md) | Invoices and their lines, issuing, voiding, payments, the invoice from a quote, the invoice page and its PDF, the Invoices section, and the panels on deals and organizations | R102–R118 |
| [Bills](specs/bills.md) | Bills from suppliers, paid and unpaid, the Bills section, the bill's page and form, an organization's Bills panel, and bills' postings | R133–R141 |
| [Cash flow](specs/cash-flow.md) | The cash flow at the top of the Money section: the months, the cash balance, the forecast, the likely deals and a month's entries | R142–R163 |
| [Profit and loss](specs/profit-and-loss.md) | The year's revenue, expenses and profit, the statement for a month, quarter or year, and the entries behind any figure | R164–R182 |
| [Balance sheet](specs/balance-sheet.md) | What the business owns, owes and belongs to the owner on any day of the last 12 months, on a slider | R183–R200 |
| [Aged balances](specs/aged-balances.md) | Who owes the business money and whom it owes, by organization and how late, on any day up to today | R201–R220 |
| [The Money section](specs/money.md) | The dashboard's Money section: what customers owe us and what the business owes its suppliers, beside the cash flow | R221–R229 |
| [The books](specs/books.md) | The accounts, the journal entries invoices, payments and the opening balance post, the checks, reading the books, the Journal, the ledgers and the Accounting panels | R120–R132 |
| [Copilot](specs/copilot.md) | The Copilot panel, its tools for the CRM and the books and its evidence, changes confirmed on cards, what it refuses, untrusted text, the OpenRouter key and its warnings, and the stand-in for OpenRouter | R57–R66 |
| [Data model](specs/data-model.md) | The tables and columns, and the rules for storing data | |
| [API](specs/api.md) | The endpoints, errors, the host check, where the rules live, and where the course's code meets this app | |
| [Libraries](specs/libraries.md) | The libraries the frontend, backend and tests use | |
| [Sample data](specs/sample-data.md) | The sample data and the R42 volume data | |
| [Testing](specs/testing.md) | What each kind of test covers | |
| [Concerns and risks](specs/concerns-and-risks.md) | What "Concern 1" to "Concern 8" and "Risk 1" to "Risk 22" mean today | |

Each area file ends with its own known limits, where it has any.

### Section numbers in code comments

Comments written before the spec was split cite its old section numbers. This is where each one went:

| Cited as | Now in |
|---|---|
| section 1 | [Overview](#overview), above |
| section 2 | the area file the index gives for the requirement |
| section 3 | [Data model](specs/data-model.md) |
| section 4 | [API](specs/api.md) |
| section 5 | [Design](specs/design.md), with each screen in its own area file |
| section 6 | [Libraries](specs/libraries.md) |
| section 7 | [Sample data](specs/sample-data.md) |
| section 8 | [Testing](specs/testing.md) |
| section 9 | [Concerns and risks](specs/concerns-and-risks.md) |

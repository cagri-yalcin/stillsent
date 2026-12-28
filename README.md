# StillSent

[![tests](https://github.com/cagri-yalcin/stillsent/actions/workflows/tests.yml/badge.svg)](https://github.com/cagri-yalcin/stillsent/actions/workflows/tests.yml)

**CORS said no. The order is gone anyway.**

A red CORS error in the browser's console does not mean that nothing happened. For many requests the browser does not ask first. The request arrives, the server does its work, and only the answer is kept from the page. StillSent says for a request whether it arrives, whether the page may read the answer, and which header decides.

**[Try it in your browser](https://cagri-yalcin.github.io/stillsent/)**. Nothing you type is sent anywhere.

![A yellow arrow reaches the server; the answer is cut off on its way back](docs/demo.png)

## Ask your own API

You need Node.js 20 or newer. There is nothing else to install.

```console
$ npx github:cagri-yalcin/stillsent https://api.example.com/orders/7
A page of https://other.example sends to https://api.example.com/orders/7

  POST, as a form sends it      ARRIVES  it is sent without asking
  POST with JSON                stopped  There is no Access-Control-Allow-Origin.
  POST with JSON and a token    stopped  There is no Access-Control-Allow-Origin.
  PUT with JSON                 stopped  There is no Access-Control-Allow-Origin.
  DELETE                        stopped  There is no Access-Control-Allow-Origin.
```

It sends `OPTIONS` requests only, the question that a browser asks. Nothing is ordered, changed or deleted. `--origin` names the website of the page, `--cookies` is for `credentials: "include"`. Only ask servers that are yours or that you may test.

## What arrives without asking

| The page sends | Does the browser ask first? | Without any CORS header |
|---|---|---|
| `GET`, `HEAD` | no | arrives |
| `POST` as a form, or as `text/plain` | no | **arrives** |
| `POST` with `application/json` | yes | stopped |
| anything with `Authorization` or an `X-…` header | yes | stopped |
| `PUT`, `PATCH`, `DELETE` | yes | stopped |
| `POST` with `mode: "no-cors"` | no | **arrives, and there is no error either** |

The reason is old: a form could always send to any website. What looks like a form needs no permission.

What protects the server: look at the `Origin` header for everything that changes something, give the login cookie `SameSite=Lax` or `Strict`, or ask for a token. A program that is no browser does not know CORS at all.

## Small things that cost hours

- `Access-Control-Allow-Origin: *` does not count when cookies go along. Neither does `*` for methods and headers.
- The origin is compared letter by letter. A `/` at the end is enough to fail. Two origins in one header fail too.
- `fetch(url, { method: "patch" })` sends `patch` and not `PATCH`, and `Access-Control-Allow-Methods: PATCH` does not cover it. `delete` and `put` are made big, `patch` is not.
- The answer to `OPTIONS` needs a status from 200 to 299. A login check that answers 401 to it breaks everything.

## How it is checked

`bench/engine.mjs` makes random requests and random answers. `bench/browser.py` lets a real browser send them from one website to another, and the server writes down what arrived. The tool has to say the same three things: does the browser ask first, does the request arrive, can the page read the answer.

In the largest run that was 100,000 requests in Chromium, 300,000 answers, with no difference. In 20,945 of the 90,022 cases in which the page got nothing, the request had arrived. Firefox gave the same 30,000 answers as Chromium in the first run on GitHub.

Every push does it again with new ones, in Chromium and in Firefox.

## Limits

- It does not say which cookies go along. That depends on `SameSite` and on the browser; [TagAlong](https://github.com/cagri-yalcin/tagalong) is about that.
- Redirects, streams as a body, private networks and the memory for earlier `OPTIONS` answers are left out.
- `CONNECT`, `TRACE` and headers that a page may never set are left out.
- Safari is not measured.
- The command line takes the answer to `OPTIONS` for the answer to the real request too. Some servers send other headers there.

## Before this

The [Fetch standard](https://fetch.spec.whatwg.org/#http-cors-protocol) has the rules and [MDN](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CORS) explains them. Most CORS testers answer “may the page read it?”. This one starts with the other question: did it arrive?

The fonts are Funnel Display and Reddit Mono (OFL).

## Türkçe özet

Tarayıcı konsolundaki kırmızı CORS hatası, isteğin gitmediği anlamına gelmez. Form gibi görünen bir `POST` için tarayıcı önce izin sormaz: istek sunucuya ulaşır, iş yapılır, yalnızca cevap sayfadan saklanır. StillSent bir isteğin ulaşıp ulaşmadığını, sayfanın cevabı okuyup okuyamayacağını ve hangi başlığın eksik olduğunu gösterir. Gerçek Chromium'da 100.000 istekle karşılaştırıldı, fark çıkmadı. Korunmak için sunucuda `Origin` başlığına bakılmalı, giriş çerezine `SameSite` verilmeli ya da belirteç (token) istenmelidir.

## Licence

MIT. Developed with Claude (AI) by İbrahim Çağrı Yalçın.

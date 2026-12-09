import Image from "next/image";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/expensi/Logo";
import { DemoButton } from "@/components/landing/DemoButton";
import { Reveal } from "@/components/landing/Reveal";
import { SettleCalculator } from "@/components/landing/SettleCalculator";

export const metadata = {
  title: "Expensi: shared bills, settled",
  description: "Split rent, trips and dinners to the paisa, keep one running balance with each person, and settle a whole group in the fewest transfers.",
};

const SPLIT_ROWS = [
  { name: "Aanya", room: "Big room", pct: 40, amt: "₹1,000" },
  { name: "Rohan", room: "Middle room", pct: 20, amt: "₹500" },
  { name: "Priya", room: "Middle room", pct: 20, amt: "₹500" },
  { name: "Karan", room: "Box room", pct: 20, amt: "₹500" },
];

const BALANCES = [
  { name: "Meera Iyer", v: 2966.84 },
  { name: "Rohan Mehta", v: -331.42 },
  { name: "Dev Patel", v: -375 },
  { name: "Kabir Singh", v: -3260 },
  { name: "Priya Nair", v: -19625.8 },
];

const PHOTOS = [
  {
    src: "/landing/anjuna-beach-goa-india-legendary-curlies-beach.jpg",
    alt: "Friends at tables in a thatched beach shack, looking out at the sea in the late afternoon",
    caption: "The trip: one shack, one bill, five ways.",
  },
  {
    src: "/landing/a-thali-famous-south-indian-meal-served.jpg",
    alt: "A South Indian thali on a banana leaf with rice, papad and small steel bowls of curries",
    caption: "The Friday thali, split by who ordered what.",
  },
  {
    src: "/landing/building-at-bangalore-near-mg-road-1.jpg",
    alt: "A street corner near MG Road in Bangalore, with an old stone building, palms and traffic",
    caption: "The flat: rent, power and Wi-Fi, every month.",
  },
];

const CREDITS = [
  ["Beach shack, Anjuna", "Vyacheslav Argenberg", "CC BY 4.0", "https://commons.wikimedia.org/wiki/File:Anjuna_Beach,_Goa,_India,_Legendary_Curlies_beach_shack_in_Anjuna,_late_afternoon.jpg"],
  ["Thali on a banana leaf", "Melanie M", "CC BY 2.0", "https://commons.wikimedia.org/wiki/File:A_Thali,_famous_South_Indian_meal_served_on_a_banana_leaf.jpg"],
  ["Near MG Road, Bangalore", "Amol.Gaitonde", "CC BY-SA 3.0", "https://commons.wikimedia.org/wiki/File:Building_At_Bangalore_near_MG_Road_1-14-2009_3-58-57_PM.JPG"],
];

const FAQ = [
  {
    q: "Does Expensi move money?",
    a: "No. You pay each other the way you already do, by UPI, cash or bank transfer, and record it in Expensi with one tap. Balances update immediately.",
  },
  {
    q: "Is it free?",
    a: "Yes. There is no paid plan and no ads.",
  },
  {
    q: "Do friends need an account?",
    a: "No. Add them by name and email and they are kept as your private contact. When they sign up with that email, their account takes over everything you split with them, automatically.",
  },
  {
    q: "Where is my data kept?",
    a: "In a PostgreSQL database on our server. Passwords are stored only as salted scrypt hashes. Your groups and bills sync to every device you log in on, and the people in a group see the same bills. You can download all of your data from Account settings.",
  },
  {
    q: "What does the demo do?",
    a: "It opens a private sandbox with three groups and two months of sample bills, no sign-up needed. It is deleted after 24 hours, unless you turn it into an account, which keeps everything you changed.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="mx-auto flex h-16 max-w-[1320px] items-center justify-between px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2" aria-label="Expensi home">
          <Logo className="size-8" />
          <span className="text-lg font-bold tracking-[-0.02em]">Expensi</span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-1 sm:gap-2">
          <a href="#how" className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground hover:text-foreground md:inline-flex">
            How it works
          </a>
          <a href="#questions" className="hidden h-10 items-center rounded-full px-4 text-sm font-semibold text-muted-foreground hover:text-foreground md:inline-flex">
            Questions
          </a>
          <Link href="/login" className="inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold hover:bg-secondary">
            Log in
          </Link>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/login?mode=signup">Sign up free</Link>
          </Button>
        </nav>
      </header>

      <main>
        {/* Hero: the claim on the left, the proof working live on the right. */}
        <section className="mx-auto grid max-w-[1320px] items-center gap-10 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-16 lg:pb-32 lg:pt-16">
          <Reveal>
            <h1 data-reveal className="text-[clamp(3rem,7.2vw,6.75rem)] font-semibold leading-[0.95] tracking-[-0.045em]">
              Shared bills, settled.
            </h1>
            <p data-reveal className="mt-8 max-w-[34rem] text-lg leading-relaxed sm:text-xl">
              Expensi splits rent, trips and dinners to the paisa, keeps one running balance with each person, and clears a whole group in the fewest UPI transfers.
            </p>
            <div data-reveal className="mt-10 flex flex-wrap items-start gap-3">
              <DemoButton label="Try the demo, no sign-up" />
              <Button asChild size="lg" variant="outline">
                <Link href="/login?mode=signup">Create a free account</Link>
              </Button>
            </div>
          </Reveal>
          <SettleCalculator />
        </section>

        {/* Where the bills come from: the flat, the trip, the dinner. */}
        <section className="mx-auto max-w-[1320px] px-5 pb-24 sm:px-8 lg:pb-36" aria-labelledby="life-h">
          <Reveal>
            <h2 id="life-h" data-reveal className="max-w-[18ch] text-[clamp(2.25rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.04em]">
              For the flat, the trip and the thali.
            </h2>
            <div className="mt-10 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] md:grid-rows-2">
              {PHOTOS.map((ph, i) => (
                <figure key={ph.src} data-reveal className={i === 0 ? "md:row-span-2" : ""}>
                  <div className={`relative overflow-hidden rounded-[24px] bg-secondary ${i === 0 ? "aspect-[4/3] md:aspect-auto md:h-full md:min-h-[520px]" : "aspect-[16/9]"}`}>
                    <Image src={ph.src} alt={ph.alt} fill sizes={i === 0 ? "(min-width: 768px) 60vw, 100vw" : "(min-width: 768px) 38vw, 100vw"} className="object-cover transition-transform duration-700 ease-out hover:scale-[1.03] motion-reduce:transition-none" />
                  </div>
                  <figcaption className="mt-2 text-sm text-muted-foreground">{ph.caption}</figcaption>
                </figure>
              ))}
            </div>
          </Reveal>
        </section>

        {/* Splits: the electricity bill split by room size, exactly as the app records it. */}
        <section id="how" className="bg-card py-24 lg:py-36">
          <Reveal className="mx-auto grid max-w-[1320px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-2 lg:gap-20">
            <div>
              <h2 data-reveal className="text-[clamp(2.25rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.04em]">
                Split it the way it was spent.
              </h2>
              <p data-reveal className="mt-6 max-w-[32rem] text-lg leading-relaxed">
                Equally, by exact amounts, by percentage or by shares. Whatever you choose, the parts add up to the total to the last paisa, and any leftover paisa goes to whoever paid.
              </p>
              <ul data-reveal className="mt-8 grid max-w-[32rem] grid-cols-2 gap-3 text-base">
                {["Equally", "Exact amounts", "Percentages", "Shares"].map((m) => (
                  <li key={m} className="rounded-[14px] bg-raised px-4 py-3 font-semibold">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
            <div data-reveal className="rounded-[24px] bg-background p-6 sm:p-8" data-ui>
              <p className="text-sm text-muted-foreground">Indiranagar Flat 3A · 5 Dec</p>
              <h3 className="mt-1 text-2xl font-semibold tracking-[-0.02em]">Electricity, BESCOM</h3>
              <p className="mt-4 text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums">₹2,500</p>
              <p className="mt-2 text-sm text-muted-foreground">Paid by Rohan, split by room size</p>
              <table className="mt-6 w-full text-sm">
                <caption className="sr-only">Each person&apos;s share</caption>
                <tbody>
                  {SPLIT_ROWS.map((r) => (
                    <tr key={r.name}>
                      <td className="py-2.5 font-semibold">{r.name}</td>
                      <td className="py-2.5 text-muted-foreground">{r.room}</td>
                      <td className="py-2.5 text-right tabular-nums">{r.pct}%</td>
                      <td className="py-2.5 text-right font-semibold tabular-nums">{r.amt}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td className="pt-3 font-semibold" colSpan={2}>
                      Adds up to
                    </td>
                    <td className="pt-3 text-right tabular-nums">100%</td>
                    <td className="pt-3 text-right font-semibold tabular-nums">₹2,500</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Reveal>
        </section>

        {/* Balances: a full field of ink, one number per person. */}
        <section className="bg-[#0f1612] py-24 text-[#eef3ef] dark:bg-[#18201c] lg:py-36">
          <Reveal className="mx-auto grid max-w-[1320px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-20">
            <div>
              <h2 data-reveal className="text-[clamp(2.25rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.04em]">
                One number with each friend.
              </h2>
              <p data-reveal className="mt-6 max-w-[32rem] text-lg leading-relaxed text-[#c9d3cd]">
                Every flat, trip and lunch nets into a single balance per person, so you know who to pay and who to remind, without opening five groups.
              </p>
            </div>
            <div data-reveal className="rounded-[24px] bg-[#18201c] p-6 dark:bg-[#222c27] sm:p-8" data-ui>
              <p className="text-sm text-[#9aa8a0]">Overall, you owe</p>
              <p className="mt-1 text-[48px] font-semibold leading-none tracking-[-0.04em] tabular-nums">₹20,625.38</p>
              <ul className="mt-8 grid grid-cols-1 gap-3">
                {BALANCES.map((b) => {
                  const w = (Math.abs(b.v) / 19625.8) * 50;
                  return (
                    <li key={b.name} data-reveal className="grid grid-cols-[minmax(0,8.5rem)_1fr_6.5rem] items-center gap-3 text-sm">
                      <span className="truncate">{b.name}</span>
                      <span className="relative h-3" aria-hidden>
                        <span className="absolute inset-y-[-4px] left-1/2 w-px bg-[#2c3732]" /> {/* taste-skill-ignore: chart zero axis */}
                        <span
                          className="absolute top-0 h-3 rounded-full"
                          style={{ width: `${w}%`, left: b.v > 0 ? "50%" : `${50 - w}%`, background: b.v > 0 ? "#3fd486" : "#eef3ef", opacity: b.v > 0 ? 1 : 0.7 }}
                        />
                      </span>
                      <span className={`text-right font-semibold tabular-nums ${b.v > 0 ? "text-[#4fd890]" : ""}`}>
                        {b.v > 0 ? "+" : "−"}₹{Math.abs(b.v).toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(b.v) ? 0 : 2 })}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        </section>

        {/* The engine: real SQL, runnable in the browser. */}
        <section className="py-24 lg:py-36">
          <Reveal className="mx-auto grid max-w-[1320px] items-center gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-20">
            <pre data-reveal className="order-2 overflow-x-auto rounded-[24px] bg-[#0f1612] p-6 text-[13px] leading-relaxed text-[#cfe9da] sm:p-8 lg:order-1">
              <code>{`-- Greedy debt simplification, in PL/pgSQL
LOOP
  i := NULL; j := NULL;
  FOR k IN 1..array_length(v_ids, 1) LOOP
    IF v_bal[k] < -0.01 AND (i IS NULL OR v_bal[k] < v_bal[i])
      THEN i := k; END IF;           -- biggest debtor
    IF v_bal[k] >  0.01 AND (j IS NULL OR v_bal[k] > v_bal[j])
      THEN j := k; END IF;           -- biggest creditor
  END LOOP;
  EXIT WHEN i IS NULL OR j IS NULL;

  v_amt    := LEAST(-v_bal[i], v_bal[j]);
  v_bal[i] := v_bal[i] + v_amt;
  v_bal[j] := v_bal[j] - v_amt;
  RETURN NEXT;                      -- one payment
END LOOP;`}</code>
            </pre>
            <div className="order-1 lg:order-2">
              <h2 data-reveal className="text-[clamp(2.25rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.04em]">
                The maths is open.
              </h2>
              <p data-reveal className="mt-6 max-w-[32rem] text-lg leading-relaxed">
                Expensi&apos;s data model also ships as a PostgreSQL schema with constraints that refuse bad data, and an in-browser SQL Lab where you can run the settle-up function yourself. Open the demo and choose SQL Lab.
              </p>
              <div data-reveal className="mt-8 flex flex-wrap gap-3">
                <DemoButton label="Open the demo" variant="secondary" />
                <Button asChild size="lg" variant="outline">
                  <a href="https://github.com/Yusuf-469/expensi" rel="noopener noreferrer" target="_blank">
                    Read the source
                  </a>
                </Button>
              </div>
            </div>
          </Reveal>
        </section>

        <section id="questions" className="bg-card py-24 lg:py-36">
          <div className="mx-auto grid max-w-[1320px] gap-12 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] lg:gap-20">
            <h2 className="text-[clamp(2.25rem,4.4vw,4rem)] font-semibold leading-[1] tracking-[-0.04em]">Questions, answered.</h2>
            <Reveal className="grid grid-cols-1 gap-2">
              {FAQ.map((f) => (
                <details key={f.q} data-reveal className="group rounded-[16px] bg-background px-5 open:pb-5 sm:px-6">
                  <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
                    {f.q}
                    <span aria-hidden className="text-2xl font-normal text-muted-foreground transition-transform group-open:rotate-45">
                      +
                    </span>
                  </summary>
                  <p className="max-w-[40rem] text-base leading-relaxed">{f.a}</p>
                </details>
              ))}
            </Reveal>
          </div>
        </section>

        <section className="bg-[#0f6638] py-24 text-white lg:py-32">
          <div className="mx-auto flex max-w-[1320px] flex-col items-start gap-8 px-5 sm:px-8 lg:flex-row lg:items-end lg:justify-between">
            <h2 className="max-w-[16ch] text-[clamp(2.5rem,5.6vw,5rem)] font-semibold leading-[0.98] tracking-[-0.04em]">Start with tonight&apos;s dinner.</h2>
            <div className="flex flex-wrap gap-3">
              <Button asChild size="lg" className="bg-white text-[#0f6638] hover:bg-white/90">
                <Link href="/login?mode=signup">Create a free account</Link>
              </Button>
              <DemoButton label="Try the demo" variant="outline" className="border-0 bg-[#0a4a28] text-white hover:bg-[#083d21]" />
            </div>
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-[1320px] px-5 pb-10 pt-16 sm:px-8">
        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
          <Link href="/login" className="hover:text-expensi">Log in</Link>
          <Link href="/login?mode=signup" className="hover:text-expensi">Sign up</Link>
          <a href="#how" className="hover:text-expensi">How it works</a>
          <a href="#questions" className="hover:text-expensi">Questions</a>
          <a href="https://github.com/Yusuf-469/expensi" rel="noopener noreferrer" target="_blank" className="hover:text-expensi">
            Source code
          </a>
        </nav>
        <p aria-hidden className="mt-12 select-none text-[clamp(4.5rem,19vw,17rem)] font-bold leading-[0.8] tracking-[-0.06em] text-foreground pb-[0.22em]">
          Expensi
        </p>
        <p className="mt-14 text-sm text-muted-foreground">
          Photographs from Wikimedia Commons:{" "}
          {CREDITS.map(([title, by, lic, href], i) => (
            <span key={href}>
              <a href={href} rel="noopener noreferrer" target="_blank" className="underline underline-offset-2 hover:text-foreground">
                {title}
              </a>{" "}
              by {by}, {lic}
              {i < CREDITS.length - 1 ? "; " : "."}
            </span>
          ))}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">© {new Date().getFullYear()} Expensi. Built with Next.js and PostgreSQL.</p>
      </footer>
    </div>
  );
}

import { Redirect } from "expo-router";
import { useEffect, useState } from "react";

import { QScreen } from "@/components/ui";
import { habitDb } from "@/lib/db/habits";
import { nextDue } from "@/lib/habit-store";
import { starterHref } from "@/lib/habits";
import { reporter } from "@/lib/log";

/** Target of the block screen's "Do my Starter version": forwards to the next due Habit (or Today). */
export default function NextHabit() {
  const [href, setHref] = useState<string | null>(null);
  useEffect(() => {
    (async () => setHref(starterHref(await nextDue(await habitDb(), Date.now()))))().catch((e) => {
      reporter("habit-next")(e);
      setHref("/");
    });
  }, []);
  return href ? <Redirect href={href as never} /> : <QScreen>{null}</QScreen>;
}

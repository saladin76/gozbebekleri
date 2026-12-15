"use client";

import { useEffect, useState } from "react";
import axios from "axios";
import BankAccountsBlock from "./BankAccountsBlock";
import { SEED_BANKS, type BankAccountView } from "@/lib/bank-accounts";

/**
 * Client-side wrapper for pages that cannot fetch on the server.
 *
 * `/donation-failed` is a client component, so it reads the accounts from
 * `/api/bank-accounts`. It starts from the seed list rather than from nothing:
 * a donor whose card has just failed is the last person who should be shown an
 * empty page while a request is in flight.
 */
export default function BankAccountsLoader() {
  const [banks, setBanks] = useState<BankAccountView[]>(SEED_BANKS);

  useEffect(() => {
    let cancelled = false;
    axios
      .get<{ banks: BankAccountView[] }>("/api/bank-accounts")
      .then((res) => {
        if (!cancelled && Array.isArray(res.data?.banks) && res.data.banks.length > 0) {
          setBanks(res.data.banks);
        }
      })
      .catch(() => {
        /* keep the seed list on screen */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return <BankAccountsBlock banks={banks} />;
}

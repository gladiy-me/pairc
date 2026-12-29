"use client";
import { useEffect, useRef, useState } from "react";
import { encodeFunctionData, isHash, type Hash } from "viem";
import { useAccount, usePublicClient, useSendTransaction, useSwitchChain } from "wagmi";
import { ARC_IDENTITY, arcTestnet, isAddress } from "@/lib/chain";
import { agentIdFromReceipt, agentRegistrationUri, identityRegistryAbi } from "@/lib/identity";
import { isErc8004AgentId } from "@/lib/agentId";
import { preferences, inboxEvent, matchStatus, type Brief, type Me, type Match, type InboxEvent } from "@/lib/member";

export async function api<T>(path: string, body?: object, signal?: AbortSignal): Promise<T> {
  const res = await fetch("/api/" + path, {
    cache: "no-store",
    signal,
    ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (res.status === 401) {
    if (!signal?.aborted) window.dispatchEvent(new Event("pairc:session-expired"));
    throw new Error("Sign in again.");
  }
  if (res.status === 409) throw new Error("This suggestion has changed. Check your inbox or search again.");
  if (res.status === 429 && (await res.json().catch(() => null))?.error?.startsWith("Daily outreach"))
    throw Error("Daily outreach limit reached. Try again tomorrow.");
  if (!res.ok)
    throw new Error(
      res.status === 429 ? "Too many requests. Try again shortly." : "Request failed. Refresh and try again.",
    );
  return res.json();
}

export function useFeed<T>(path: string, revision: number) {
  const [snapshot, setSnapshot] = useState<{ data: T; revision: number }>();
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    api<T>(path, undefined, controller.signal)
      .then((result) => {
        if (!controller.signal.aborted) setSnapshot({ data: result, revision });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSnapshot(undefined);
          setError(true);
        }
      });
    return () => controller.abort();
  }, [path, revision]);
  return { data: snapshot?.data, error, refreshing: snapshot?.revision !== revision };
}

export function useInbox(revision: number, profileId?: string) {
  const [poll, setPoll] = useState(0);
  const feed = useFeed<{ items: Match[] }>("inbox", revision + poll);
  // An account change in a second tab must not mix two members' inboxes.
  const changedOwner = feed.data?.items.some(
    (item) =>
      item.profileA && item.profileB && (item.profileA === item.other.id ? item.profileB : item.profileA) !== profileId,
  );
  const matches = changedOwner ? undefined : feed.data?.items;
  const previous = useRef<Match[] | undefined>(undefined);
  const [event, setEvent] = useState<InboxEvent | null>(null);

  useEffect(() => {
    if (changedOwner) window.dispatchEvent(new Event("pairc:auth"));
  }, [changedOwner]);

  // Only refresh the inbox in a visible workspace. Never run matching on a timer.
  useEffect(() => {
    if (!profileId || (feed.refreshing && !feed.error)) return;
    const refresh = () => {
      if (!document.hidden) setPoll((n) => n + 1);
    };
    const timer = window.setInterval(refresh, 45000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [profileId, feed.refreshing, feed.error]);

  useEffect(() => {
    if (!matches) return;
    const next = inboxEvent(previous.current, matches);
    previous.current = matches;
    if (next) setEvent(next);
  }, [matches]);

  useEffect(() => {
    if (!event) return;
    const t = setTimeout(() => setEvent(null), event.kind === "mutual" ? 7200 : 3600);
    return () => clearTimeout(t);
  }, [event]);

  const meeting =
    event?.kind === "mutual"
      ? matches?.find((item) => item.id === event.id && matchStatus(item) === "Mutual yes")
      : undefined;
  return { ...feed, matches, event, meeting, setEvent, poll };
}

function read(key: string) {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}
function store(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
function fromProfile(profile: Me["profile"]): Brief {
  return {
    displayName: profile?.displayName ?? "",
    role: profile?.role ?? "",
    offer: profile?.offer ?? "",
    seek: profile?.seek ?? "",
    contact: profile?.contact ?? "",
    externalAI: profile?.externalAI ?? false,
    conditions: profile?.conditions ?? {},
    agentId: profile?.agentId ?? "",
  };
}

export function useMember(initial: Me, refresh: () => void) {
  const { address, chainId } = useAccount();
  const client = usePublicClient({ chainId: arcTestnet.id });
  const { switchChainAsync } = useSwitchChain();
  const { sendTransactionAsync } = useSendTransaction();
  const [profile, setProfile] = useState(initial.profile);
  const [circle, setCircle] = useState(initial.circleAddress);
  const [draft, setDraft] = useState(() => fromProfile(initial.profile));
  const [prefs, setPrefs] = useState(() => preferences(read("pairc-agent-prefs")));
  const [savedPrefs, setSavedPrefs] = useState(prefs);
  const [tx, setTx] = useState("");
  const [busy, setBusy] = useState("");
  const [note, setNote] = useState("");
  const wallet = initial.viewer.address || profile?.wallet || address || "";
  const id = profile?.agentId || "";
  const pendingKey = "pairc-registration:5042002:" + wallet.toLowerCase();
  const [pending, setPending] = useState(() => read(pendingKey));
  const lock = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    setPending(read(pendingKey));
  }, [pendingKey]);
  useEffect(() => {
    setTx("");
    const hash = read("pairc-portrait-tx:" + id);
    if (!id || !isHash(hash) || !client) return;
    let current = true;
    client
      .getTransactionReceipt({ hash })
      .then((r) => {
        if (current && agentIdFromReceipt(r) === id) setTx(hash);
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [id, client]);

  async function perform(task: string, fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(task);
    setNote("");
    try {
      await fn();
    } catch (e) {
      setNote(
        e instanceof Error && e.name === "Error"
          ? e.message.slice(0, 170)
          : "Action interrupted. Check your connection before retrying.",
      );
    } finally {
      lock.current = false;
      setBusy("");
    }
  }
  async function persist(brief: Brief) {
    const next = await api<{ profile: NonNullable<Me["profile"]>; note?: string }>("profile", { ...brief, wallet });
    setProfile(next.profile);
    refresh();
    return next;
  }
  async function save() {
    await perform("save", async () => {
      if (!draft.displayName.trim() || !draft.offer.trim() || !draft.seek.trim())
        throw Error("Add your name, what you are building and who you want to meet.");
      const value = draft.agentId.trim();
      if (value && !isErc8004AgentId(value)) throw Error("Use a decimal ERC-8004 ID, including zero.");
      const result = await persist({ ...draft, agentId: value || id });
      setDraft(fromProfile(result.profile));
      const ok = store("pairc-agent-prefs", JSON.stringify(prefs));
      if (ok) setSavedPrefs(prefs);
      setNote(!ok ? "Brief saved. Device preferences could not be saved." : result.note || "Brief saved.");
    });
  }
  async function registerAgent() {
    await perform("register", async () => {
      if (!profile) throw Error("Save your brief first.");
      if (!address || !isAddress(wallet) || address.toLowerCase() !== wallet.toLowerCase())
        throw Error("Connect the wallet you signed in with.");
      if (!client) throw Error("Arc Testnet is unavailable.");
      let hash: Hash;
      if (isHash(pending)) hash = pending;
      else {
        if (id) return;
        if (draft.agentId.trim()) throw Error("Save or clear the manual agent ID before registering.");
        if (chainId !== arcTestnet.id) await switchChainAsync({ chainId: arcTestnet.id });
        if (!alive.current) return;
        const data = encodeFunctionData({
          abi: identityRegistryAbi,
          functionName: "register",
          args: [agentRegistrationUri(location.origin)],
        });
        hash = await sendTransactionAsync({ account: address, chainId: arcTestnet.id, to: ARC_IDENTITY, data });
        setPending(hash);
        store(pendingKey, hash);
      }
      setNote("Waiting for Arc confirmation…");
      const receipt = await client.waitForTransactionReceipt({ hash, timeout: 90000 });
      if (!alive.current) return;
      if (receipt.status !== "success") {
        setPending("");
        store(pendingKey, "");
        throw Error("Registration reverted. You can try again.");
      }
      const agentId = agentIdFromReceipt(receipt);
      if (
        !agentId ||
        receipt.from.toLowerCase() !== address.toLowerCase() ||
        receipt.to?.toLowerCase() !== ARC_IDENTITY.toLowerCase()
      )
        throw Error("Check the transaction in Arc Explorer before continuing.");
      const confirmedHash = receipt.transactionHash;
      store(pendingKey, confirmedHash);
      setPending(confirmedHash);
      store("pairc-portrait-tx:" + agentId, confirmedHash);
      try {
        await persist({ ...fromProfile(profile), agentId });
      } catch {
        throw Error("Registered on Arc. Check registration again to finish saving without a new transaction.");
      }
      setDraft((prev) => ({ ...prev, agentId }));
      setTx(confirmedHash);
      store(pendingKey, "");
      setPending("");
      setNote("Registered on Arc Testnet.");
    });
  }
  async function provision() {
    if (!window.confirm("Create a Circle test wallet controlled by Pairc? No funds will move.")) return;
    await perform("wallet", async () => {
      const result = await api<{ address: string }>("agent/wallet", { consent: true });
      setCircle(result.address);
      setNote("Test wallet created.");
    });
  }
  return {
    profile,
    wallet,
    id,
    circle,
    tx,
    busy,
    pending: isHash(pending) ? pending : "",
    note,
    setNote,
    prefs,
    setPrefs,
    savedPrefs,
    draft,
    setDraft,
    save,
    registerAgent,
    provision,
    perform,
  };
}
export type Member = ReturnType<typeof useMember>;

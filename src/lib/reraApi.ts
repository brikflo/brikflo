// IndiaPropertyRegister RERA Verification API — client + credit budget.
//
// Source: https://indiapropertyregister.com/api/rera-verification-api
// and its OpenAPI spec https://indiapropertyregister.com/api/v1/openapi.json
// (both read 30 Nov 2026; see docs/real-data-sources.md).
//
// Pricing (verified from the provider page): ₹0.40 per SUCCESSFUL call
// (HTTP 200 — including a 200 with an empty list). Errors, not-found
// lookups (404) and refused calls are free. New accounts get ₹50 of free
// credit, about 125 calls, with no card. HTTP 402 = wallet empty.
// GET /account and GET /account/usage are marked "(free)" in the spec, so
// the sync script reconciles its local counter against /account for free.
//
// Licence (OpenAPI info block): own business use, commercial included, and
// showing individual records to users are allowed; resale, redistribution,
// competing databases and AI training need written permission. So Brikflo
// may store RERA records and show them next to a listing, but must NOT
// republish the register wholesale.
//
// Auth: Authorization: Bearer <key> (or X-API-Key). The key comes from the
// INDIA_PROPERTY_REGISTER_KEY env var — never hardcode it, never log it.
// This module is pure HTTP + types; it never touches the database. The
// credit ledger lives in the rera_sync_state table and is managed by
// scripts/rera-sync.ts, which wires its counter into CreditBudget below.

export const RERA_API_BASE = 'https://indiapropertyregister.com/api/v1';
export const COST_PER_CALL_INR = 0.4;
export const FREE_CREDIT_INR = 50;
/** Hard ceiling for the free credit: 50 / 0.40 = 125 billable calls. */
export const MAX_FREE_CALLS = 125;
/** Projects returned per list page (provider-fixed). */
export const PAGE_SIZE = 50;

/** One row of GET /rera/projects. Field names per the provider docs page. */
export interface ReraProjectSummary {
  reg_no: string;
  name: string;
  promoter?: string | null;
  status?: string | null;
  registered_on?: string | null;
  completion_date?: string | null;
  locality?: string | null;
  district?: string | null;
  state?: string | null;
  units?: number | null;
  /** Extra fields the API may return — kept so nothing is silently lost. */
  [key: string]: unknown;
}

export interface ReraProjectsPage {
  projects: ReraProjectSummary[];
  page: number;
  page_size: number;
  has_more: boolean;
}

export interface ReraUnitInventory {
  kind?: string | null;
  type?: string | null;
  units?: number | null;
  booked?: number | null;
  amin?: number | null;
  amax?: number | null;
  [key: string]: unknown;
}

/** One project from GET /rera/project (adds detail over the list row). */
export interface ReraProjectDetail extends ReraProjectSummary {
  address?: string | null;
  survey_numbers?: string | null;
  unit_inventory?: ReraUnitInventory[] | null;
  other?: unknown;
  read_on?: string | null;
  url?: string | null;
}

/** GET /account — wallet balance and calls remaining. Free call. The exact
 *  JSON shape is not published in the docs, so every field is optional and
 *  parsed defensively. */
export interface ReraAccount {
  balance?: number | null;
  balance_inr?: number | null;
  wallet_balance?: number | null;
  calls_remaining?: number | null;
  remaining_calls?: number | null;
  price_per_call?: number | null;
  [key: string]: unknown;
}

export interface StateInfo {
  /** LGD state code, e.g. 27 for Maharashtra. */
  lgd: number;
  name: string;
  /** RERA projects the register holds for this state (provider page). */
  projects?: number | null;
  [key: string]: unknown;
}

export class ReraApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly body?: string,
  ) {
    super(message);
    this.name = 'ReraApiError';
  }
}

export class ReraInsufficientBalanceError extends ReraApiError {
  constructor() {
    super('IndiaPropertyRegister wallet is empty (HTTP 402) — top up or stop.', 402);
    this.name = 'ReraInsufficientBalanceError';
  }
}

/** Local credit ledger. The sync script persists `used` in the
 *  rera_sync_state table after every billable call and restores it on start,
 *  so a crash or a re-run can never overspend the free credit. */
export class CreditBudget {
  constructor(
    public used = 0,
    public readonly limit = MAX_FREE_CALLS,
  ) {}

  get remaining(): number {
    return Math.max(0, this.limit - this.used);
  }

  get exhausted(): boolean {
    return this.used >= this.limit;
  }

  /** Throw before any billable request when the budget is gone. */
  checkBeforeCall(): void {
    if (this.exhausted) {
      throw new Error(
        `RERA credit budget exhausted: ${this.used}/${this.limit} billable calls used ` +
          `(${this.used * COST_PER_CALL_INR} of ₹${FREE_CREDIT_INR} free credit). ` +
          `No further API calls will be made.`,
      );
    }
  }

  /** Record one billable (HTTP 200) call. Called by the client after the
   *  response arrives — never for 4xx/5xx, which the provider does not bill. */
  recordBillableCall(): void {
    this.used += 1;
  }

  /** Adopt the provider's own remaining-calls figure when it is LOWER than
   *  the local count (safer direction only — never raises the budget). */
  reconcileWithAccount(account: ReraAccount): void {
    const remaining =
      account.calls_remaining ?? account.remaining_calls ?? null;
    if (typeof remaining === 'number' && Number.isFinite(remaining)) {
      const providerUsed = this.limit - Math.max(0, Math.floor(remaining));
      if (providerUsed > this.used) this.used = providerUsed;
    }
  }
}

// ---------------------------------------------------------------------------
// States. LGD codes are the Local Government Directory standard; only
// Maharashtra (27) is confirmed against the provider's own docs (its curl
// example uses state=27 with a MahaRERA number). The rest MUST be confirmed
// against GET /states on the first live run — scripts/rera-sync.ts does this
// with --verify-codes (1 billable call) and persists the verified table.
// Project counts are from the provider page, read 30 Nov 2026.
// Delhi is NOT covered by this API at all (no free RERA list either —
// Worker 1's gap list will confirm; Delhi verification needs another route).
// ---------------------------------------------------------------------------
export interface CoveredState {
  name: string;
  lgd: number;
  projects: number;
}

export const COVERED_STATES: CoveredState[] = [
  { name: 'Andhra Pradesh', lgd: 28, projects: 7182 },
  { name: 'Assam', lgd: 18, projects: 1317 },
  { name: 'Bihar', lgd: 10, projects: 2029 },
  { name: 'Chhattisgarh', lgd: 22, projects: 2222 },
  { name: 'Goa', lgd: 30, projects: 35 },
  { name: 'Gujarat', lgd: 24, projects: 17634 },
  { name: 'Haryana', lgd: 6, projects: 2191 },
  { name: 'Himachal Pradesh', lgd: 2, projects: 284 },
  { name: 'Jammu & Kashmir', lgd: 1, projects: 6 },
  { name: 'Jharkhand', lgd: 20, projects: 1180 },
  { name: 'Karnataka', lgd: 29, projects: 9021 },
  { name: 'Kerala', lgd: 32, projects: 1686 },
  { name: 'Madhya Pradesh', lgd: 23, projects: 5478 },
  { name: 'Maharashtra', lgd: 27, projects: 50488 },
  { name: 'Meghalaya', lgd: 17, projects: 2 },
  { name: 'Odisha', lgd: 21, projects: 1603 },
  { name: 'Punjab', lgd: 3, projects: 2107 },
  { name: 'Rajasthan', lgd: 8, projects: 5403 },
  { name: 'Tamil Nadu', lgd: 33, projects: 37117 },
  { name: 'Telangana', lgd: 36, projects: 11431 },
  { name: 'Uttarakhand', lgd: 5, projects: 698 },
  { name: 'Uttar Pradesh', lgd: 9, projects: 3864 },
  { name: 'West Bengal', lgd: 19, projects: 6224 },
];

export const TOTAL_COVERED_PROJECTS = COVERED_STATES.reduce(
  (sum, s) => sum + s.projects,
  0,
); // 169,202 per the provider page

/** Pages (50 each) needed to list a whole state. */
export function pagesForState(state: CoveredState): number {
  return Math.ceil(state.projects / PAGE_SIZE);
}

/** Resolve a state given as a name ("Goa", "maharashtra") or an LGD code
 *  (27 or "27"). Throws on unknown input — never guess a code. */
export function resolveState(input: string | number): CoveredState {
  if (typeof input === 'number' || /^\d+$/.test(String(input).trim())) {
    const lgd = Number(input);
    const hit = COVERED_STATES.find((s) => s.lgd === lgd);
    if (!hit) throw new Error(`No covered state with LGD code ${lgd}.`);
    return hit;
  }
  const needle = String(input).trim().toLowerCase();
  const hit = COVERED_STATES.find((s) => s.name.toLowerCase() === needle);
  if (!hit) {
    throw new Error(
      `Unknown state "${input}". Covered states: ${COVERED_STATES.map((s) => s.name).join(', ')}. ` +
        `Delhi is not covered by this API.`,
    );
  }
  return hit;
}

// ---------------------------------------------------------------------------
// Client
// ---------------------------------------------------------------------------
export interface ListProjectsParams {
  state: number;
  district?: number;
  /** 6-digit pincode — scopes the list to one pincode (newest 50 first).
   *  This is the cheap way to cover a big-state metro: 1 call per pincode
   *  page instead of paging the whole state. */
  pincode?: string;
  page?: number;
}

export class ReraApiClient {
  private readonly budget: CreditBudget;

  constructor(
    private readonly apiKey: string,
    budget?: CreditBudget,
    private readonly baseUrl: string = RERA_API_BASE,
  ) {
    if (!apiKey) {
      throw new Error(
        'IndiaPropertyRegister API key is missing. Set INDIA_PROPERTY_REGISTER_KEY ' +
          '(sign up free at https://indiapropertyregister.com/signup — no card).',
      );
    }
    this.budget = budget ?? new CreditBudget();
  }

  get creditBudget(): CreditBudget {
    return this.budget;
  }

  private async get<T>(
    path: string,
    opts: { billable: boolean },
  ): Promise<T> {
    if (opts.billable) this.budget.checkBeforeCall();
    const res = await fetch(`${this.baseUrl}${path}`, {
      headers: { Authorization: `Bearer ${this.apiKey}` },
    });
    if (res.status === 402) throw new ReraInsufficientBalanceError();
    if (res.status === 401 || res.status === 403) {
      throw new ReraApiError(
        `IndiaPropertyRegister auth failed (HTTP ${res.status}) — check INDIA_PROPERTY_REGISTER_KEY.`,
        res.status,
      );
    }
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new ReraApiError(
        `IndiaPropertyRegister request failed: GET ${path} → HTTP ${res.status}.`,
        res.status,
        body.slice(0, 500),
      );
    }
    // HTTP 200 on a billable endpoint is billed — even an empty list.
    if (opts.billable) this.budget.recordBillableCall();
    return (await res.json()) as T;
  }

  /** Wallet balance / calls remaining. Marked "(free)" in the spec — the
   *  sync script calls this first and reconciles the local counter. */
  async getAccount(): Promise<ReraAccount> {
    return this.get<ReraAccount>('/account', { billable: false });
  }

  /** All states with LGD codes and counts. NOT marked free in the spec, so
   *  treat as billable (₹0.40). Used only to verify the built-in LGD table. */
  async listStates(): Promise<StateInfo[]> {
    const data = await this.get<unknown>('/states', { billable: true });
    if (Array.isArray(data)) return data as StateInfo[];
    if (data && typeof data === 'object') {
      const obj = data as Record<string, unknown>;
      if (Array.isArray(obj.states)) return obj.states as StateInfo[];
      if (Array.isArray(obj.data)) return obj.data as StateInfo[];
    }
    throw new Error('Unexpected /states response shape — cannot verify LGD codes.');
  }

  /** One page (50) of a state's projects, newest registration first. */
  async listProjects(params: ListProjectsParams): Promise<ReraProjectsPage> {
    const q = new URLSearchParams({ state: String(params.state) });
    if (params.district !== undefined) q.set('district', String(params.district));
    if (params.pincode) q.set('pincode', params.pincode);
    q.set('page', String(params.page ?? 1));
    const data = await this.get<Record<string, unknown>>(
      `/rera/projects?${q.toString()}`,
      { billable: true },
    );
    const projects = (Array.isArray(data.projects)
      ? data.projects
      : Array.isArray(data.data)
        ? data.data
        : []) as ReraProjectSummary[];
    return {
      projects,
      page: typeof data.page === 'number' ? data.page : (params.page ?? 1),
      page_size:
        typeof data.page_size === 'number' ? data.page_size : PAGE_SIZE,
      has_more: data.has_more === true,
    };
  }

  /** One project by state + registration number, with unit inventory and
   *  the builder's court cases where published. 404 (not found) is free. */
  async getProject(state: number, regNo: string): Promise<ReraProjectDetail | null> {
    const q = new URLSearchParams({ state: String(state), reg_no: regNo });
    try {
      const data = await this.get<Record<string, unknown>>(
        `/rera/project?${q.toString()}`,
        { billable: true },
      );
      const project =
        data && typeof data === 'object' && data.project &&
        typeof data.project === 'object'
          ? (data.project as Record<string, unknown>)
          : data;
      return project as unknown as ReraProjectDetail;
    } catch (err) {
      if (err instanceof ReraApiError && err.status === 404) return null;
      throw err;
    }
  }
}

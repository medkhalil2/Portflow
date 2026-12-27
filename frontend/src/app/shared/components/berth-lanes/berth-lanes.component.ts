import { Component, computed, input, output } from '@angular/core';
import { CommonModule } from '@angular/common';

export interface BerthBooking {
  id: string;
  vesselName: string;
  vesselImo: string;
  status: string;
  start: string | Date;
  end: string | Date;
}

export interface BerthLane {
  id: string;
  code: string;
  name: string;
  spec: string;
  /** Can this vessel use the berth at all? When false, `reason` says why. */
  fits: boolean;
  reason?: string;
  bookings: BerthBooking[];
}

export interface LanePick {
  berthId: string;
  start: Date;
}

const HOUR = 60 * 60 * 1000;
const SNAP = 30 * 60 * 1000;
const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const nextDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);

/**
 * Berth lanes board: one lane per berth on a shared time axis covering the call's
 * tide window. Click a free stretch on a lane to put the window there; arrow keys
 * nudge it. The parent owns the dates; this component only draws and proposes.
 */
@Component({
  selector: 'app-berth-lanes',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div
      class="board"
      tabindex="0"
      role="application"
      aria-label="Berth availability board. Arrow keys move the window by 30 minutes, Shift plus arrow by 6 hours."
      (keydown)="onKey($event)"
    >
      <div class="labels">
        <div class="ruler-label">Berth</div>
        @for (lane of lanes(); track lane.id) {
          <div class="lane-label" [class.off]="!lane.fits" [class.on]="lane.id === selBerthId()">
            <div class="code">{{ lane.code }}<span class="chip" [class.nofit]="!lane.fits">{{ lane.fits ? 'fits' : 'no fit' }}</span></div>
            <div class="spec">{{ lane.name }}<br />{{ lane.spec }}</div>
          </div>
        }
      </div>

      <div class="scroll">
        <div class="inner" [style.min-width.px]="axis().minWidth">
          <div class="ruler">
            @for (day of axis().days; track day.left) {
              <div class="day" [style.left.%]="day.left" [style.width.%]="day.width">
                {{ day.weekday }}<small>{{ day.date }}</small>
              </div>
              @for (t of day.ticks; track t.left) {
                <span class="tick" [style.left.%]="t.left">{{ t.label }}</span>
              }
            }
          </div>

          @for (lane of lanes(); track lane.id) {
            <div
              class="track"
              [class.off]="!lane.fits"
              [attr.data-lane]="lane.id"
              (click)="onTrackClick($event, lane)"
            >
              <div class="tide" [style.left.%]="axis().tideLeft" [style.width.%]="axis().tideRight - axis().tideLeft"></div>
              @for (day of axis().days; track day.left) {
                <div class="gl day-line" [style.left.%]="day.left"></div>
                @for (t of day.ticks; track t.left) {
                  <div class="gl" [style.left.%]="t.left"></div>
                }
              }

              @for (bar of barsFor(lane); track bar.id) {
                <div class="bk" [style.left.%]="bar.left" [style.width.%]="bar.width" [attr.title]="bar.title">
                  <b>{{ bar.vesselName }}</b><i>IMO {{ bar.vesselImo }}</i>
                </div>
              }

              @if (best(); as b) {
                @if (b.berthId === lane.id) {
                  <div class="ghost" [style.left.%]="pct(b.start)" [style.width.%]="pct(b.end) - pct(b.start)">best fit</div>
                }
              }

              @if (selection(); as sel) {
                @if (lane.id === selBerthId()) {
                  <div class="sel" [class.bad]="sel.problem" [style.left.%]="sel.left" [style.width.%]="sel.width">
                    <b>{{ sel.problem ? 'Conflict' : vesselName() }}</b><span>{{ sel.label }}</span>
                  </div>
                }
              }

              @if (!lane.fits) {
                <div class="reason">{{ lane.reason }}</div>
              }
            </div>
          }
        </div>
      </div>
    </div>

    <ul class="key">
      <li><i class="k-sel"></i>Your window</li>
      <li><i class="k-bk"></i>Booked</li>
      <li><i class="k-best"></i>Best fit</li>
      <li><i class="k-tide"></i>Inside tide window</li>
      @if (loading()) {
        <li class="loading">Loading bookings…</li>
      }
    </ul>
    <p class="hint">Click any free stretch on a berth to put the window there. Arrow keys nudge it by 30 min, Shift+arrows by 6 h.</p>
  `,
  styles: [
    `
      :host { display: block; --panel:#1d2126; --line:#24405A; --line2:#1A3249; --tx:#E8EFF3; --mute:#9FB3C4; --dim:#929BA4; --amber:#F59E0B; --booked:#3b4249; --booked-b:#52667A; --red:#EF4444; }
      .board { display:grid; grid-template-columns:200px 1fr; border:1px solid var(--line); border-radius:10px; background:var(--panel); color:var(--tx); overflow:hidden; }
      .board:focus-visible { outline:2px solid var(--amber); outline-offset:2px; }
      .ruler-label { height:56px; padding:0 14px 10px; display:flex; align-items:flex-end; color:var(--dim); font-size:14px; border-bottom:1px solid var(--line); border-right:1px solid var(--line); }
      .lane-label { height:84px; padding:12px 14px; border-bottom:1px solid var(--line2); border-right:1px solid var(--line); }
      .lane-label:last-child { border-bottom:0; }
      .lane-label.off { opacity:.8; }
      .lane-label.on { box-shadow: inset 3px 0 0 var(--amber); }
      .code { font:500 18px 'Fira Code',ui-monospace,monospace; }
      .chip { margin-left:8px; padding:1px 7px; border-radius:99px; font:400 12px 'Schibsted Grotesk',sans-serif; border:1px solid #3a6b4d; color:#7bd3a0; }
      .chip.nofit { border-color:var(--line); color:var(--mute); }
      .spec { margin-top:2px; color:var(--dim); font-size:14px; line-height:1.3; }
      .scroll { overflow-x:auto; }
      .inner { position:relative; }
      .ruler { position:relative; height:56px; border-bottom:1px solid var(--line); }
      .day { position:absolute; top:0; bottom:0; border-left:1px solid var(--line); padding:8px 10px; font-weight:500; font-size:14px; }
      .day small { margin-left:6px; color:var(--dim); font-weight:400; }
      .tick { position:absolute; bottom:4px; padding-left:4px; font:400 12px 'Fira Code',monospace; color:var(--dim); }
      .track { position:relative; height:84px; border-bottom:1px solid var(--line2); cursor:crosshair;
        background:repeating-linear-gradient(135deg,transparent 0 6px,#ffffff08 6px 7px); }
      .track:last-child { border-bottom:0; }
      .track.off { cursor:not-allowed; opacity:.8; }
      .tide { position:absolute; top:0; bottom:0; background:#252a30; }
      .gl { position:absolute; top:0; bottom:0; border-left:1px solid var(--line2); }
      .gl.day-line { border-left-color:var(--line); }
      .bk { position:absolute; top:14px; height:56px; padding:6px 9px; overflow:hidden; white-space:nowrap; border-radius:6px; background:var(--booked); border-left:3px solid var(--booked-b); }
      .bk b { display:block; font-weight:500; font-size:14px; }
      .bk i { font:400 12px 'Fira Code',monospace; color:var(--mute); }
      .ghost { position:absolute; top:14px; height:56px; padding:6px 9px; border-radius:6px; border:1.5px dashed #F59E0B88; color:#F59E0Bcc; font-size:14px; pointer-events:none; }
      .sel { position:absolute; top:10px; height:64px; padding:7px 10px; overflow:hidden; white-space:nowrap; border-radius:7px; background:var(--amber); color:#1b1305; pointer-events:none; box-shadow:0 0 0 3px #F59E0B33,0 6px 18px #0008; }
      .sel b { display:block; font-size:14px; font-weight:600; }
      .sel span { font:400 12px 'Fira Code',monospace; }
      .sel.bad { background:#EF4444d9; color:#fff; box-shadow:0 0 0 3px #EF444444,0 6px 18px #0008; }
      .reason { position:absolute; inset:0; display:flex; align-items:center; padding-left:18px; color:var(--mute); font-size:14px; }
      .key { display:flex; flex-wrap:wrap; gap:18px; margin:12px 0 0; padding:0; list-style:none; font-size:14px; color:#586069; }
      :host-context(.dark) .key { color:var(--mute); }
      .key li { display:flex; align-items:center; }
      .key i { display:inline-block; width:12px; height:12px; margin-right:6px; border-radius:3px; }
      .k-sel { background:var(--amber); } .k-bk { background:var(--booked); border-left:3px solid var(--booked-b); }
      .k-best { border:1.5px dashed #F59E0B88; } .k-tide { background:#252a30; border:1px solid var(--line); }
      .hint { margin:8px 0 0; font-size:14px; color:#586069; }
      :host-context(.dark) .hint { color:var(--dim); }
    `,
  ],
})
export class BerthLanesComponent {
  tideStart = input.required<Date>();
  tideEnd = input.required<Date>();
  lanes = input<BerthLane[]>([]);
  selBerthId = input<string | null>(null);
  selStart = input<Date | null>(null);
  selEnd = input<Date | null>(null);
  best = input<{ berthId: string; start: Date; end: Date } | null>(null);
  vesselName = input('Selected');
  loading = input(false);

  /** A free spot was clicked: the lane and the (30-minute snapped) start proposed. */
  picked = output<LanePick>();
  /** Arrow-key nudge, in milliseconds (negative = earlier). */
  nudged = output<number>();

  axis = computed(() => {
    const from = startOfDay(this.tideStart());
    let to = startOfDay(this.tideEnd());
    if (to.getTime() < this.tideEnd().getTime()) to = nextDay(to);
    if (to.getTime() <= from.getTime()) to = nextDay(from);
    const span = to.getTime() - from.getTime();
    const pct = (t: number) => Math.min(100, Math.max(0, ((t - from.getTime()) / span) * 100));

    const days: Array<{ left: number; width: number; weekday: string; date: string; ticks: Array<{ left: number; label: string }> }> = [];
    for (let d = new Date(from); d < to; d = nextDay(d)) {
      const end = Math.min(nextDay(d).getTime(), to.getTime());
      days.push({
        left: pct(d.getTime()),
        width: pct(end) - pct(d.getTime()),
        weekday: d.toLocaleDateString([], { weekday: 'short' }),
        date: d.toLocaleDateString([], { day: 'numeric', month: 'short' }),
        ticks: [6, 12, 18].map((h) => ({
          left: pct(new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime()),
          label: String(h).padStart(2, '0'),
        })),
      });
    }
    return {
      from: from.getTime(),
      span,
      days,
      tideLeft: pct(this.tideStart().getTime()),
      tideRight: pct(this.tideEnd().getTime()),
      minWidth: Math.max(640, days.length * 230),
      pct,
    };
  });

  pct = (d: Date): number => this.axis().pct(d.getTime());

  barsFor(lane: BerthLane) {
    const { pct } = this.axis();
    return lane.bookings
      .map((b) => ({ b, s: new Date(b.start).getTime(), e: new Date(b.end).getTime() }))
      .filter((x) => Number.isFinite(x.s) && Number.isFinite(x.e) && x.e > x.s)
      .map(({ b, s, e }) => ({
        id: b.id,
        vesselName: b.vesselName,
        vesselImo: b.vesselImo,
        left: pct(s),
        width: Math.max(0.6, pct(e) - pct(s)),
        title: `${b.vesselName} (IMO ${b.vesselImo}) · ${this.fmt(s)} – ${this.fmt(e)}`,
      }));
  }

  selection = computed(() => {
    const s = this.selStart();
    const e = this.selEnd();
    if (!s || !e || !(e > s)) return null;
    const lane = this.lanes().find((l) => l.id === this.selBerthId());
    const { pct } = this.axis();
    const overlaps = (lane?.bookings ?? []).some(
      (b) => s.getTime() < new Date(b.end).getTime() && e.getTime() > new Date(b.start).getTime()
    );
    const outside = s < this.tideStart() || e > this.tideEnd();
    const hours = (e.getTime() - s.getTime()) / HOUR;
    return {
      left: pct(s.getTime()),
      width: Math.max(0.6, pct(e.getTime()) - pct(s.getTime())),
      problem: overlaps || outside,
      label: `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`,
    };
  });

  onTrackClick(event: MouseEvent, lane: BerthLane): void {
    if (!lane.fits) return;
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (rect.width === 0) return;
    const { from, span } = this.axis();
    const fraction = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
    const snapped = Math.round((from + fraction * span) / SNAP) * SNAP;
    this.picked.emit({ berthId: lane.id, start: new Date(snapped) });
  }

  onKey(event: KeyboardEvent): void {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const step = event.shiftKey ? 6 * HOUR : SNAP;
    this.nudged.emit(event.key === 'ArrowRight' ? step : -step);
    event.preventDefault();
  }

  private fmt(ms: number): string {
    return new Date(ms).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}

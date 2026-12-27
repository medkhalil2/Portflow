import { Component, computed, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { BerthStatus, VesselType } from '@port-management/shared';
import { getShipMedia } from '../../utils/ship-media.util';

export type MapBerthEffectiveStatus = BerthStatus | 'BERTHED';

export interface MapBerthItem {
  id: string;
  code: string;
  name: string;
  length: number;
  maxDraft: number;
  craneProfile: string;
  status: BerthStatus;
  liveStatus?: MapBerthEffectiveStatus;
  coordinates?: { lat: number; lng: number };
  currentCall?: {
    id?: string;
    vesselName?: string;
    vesselType?: VesselType | string;
    shippingLineCode?: string;
    assignedWindow?: {
      start: string | Date;
      end: string | Date;
    };
  } | null;
}

interface PositionedBerth {
  berth: MapBerthItem;
  status: MapBerthEffectiveStatus;
  x: number;
  width: number;
  centerX: number;
}

@Component({
  selector: 'app-port-berth-map',
  standalone: true,
  imports: [CommonModule, RouterLink],
  template: `
    <div class="rounded-xl border border-[#DDE5EA] dark:border-[#24405A] bg-white dark:bg-[#12263A] shadow-sm overflow-hidden">
      <!-- Header -->
      <div class="px-5 py-3.5 border-b border-[#DDE5EA] dark:border-[#24405A] bg-[#F4F8F9] dark:bg-[#0B1A28]">
        <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <!-- No icon tile: the map below already says what this is. -->
          <div class="min-w-0">
            <div class="flex items-baseline gap-3">
              <h3 class="text-body font-medium text-neutral-900 dark:text-neutral-50">{{ title() }}</h3>
              <span class="text-caption text-neutral-500 dark:text-neutral-400 tabular-nums">
                {{ berths().length }} berths / {{ totalQuayMeters() }}m
              </span>
            </div>
            <p class="text-xs text-neutral-500 dark:text-neutral-400 mt-1">{{ subtitle() }}</p>
          </div>

          <!-- Filter pills & Zoom Controls -->
          <div class="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              (click)="statusFilter.set('ALL')"
              class="px-2.5 py-1 rounded-md text-xs font-medium transition-colors border"
              [class]="statusFilter() === 'ALL'
                ? 'bg-[#12263A] text-[#F4F8F9] border-[#12263A] dark:bg-[#F4F8F9] dark:text-[#12263A] dark:border-[#F4F8F9]'
                : 'bg-white text-[#3E5B73] border-[#DDE5EA] hover:bg-[#E8EFF3] dark:bg-[#1A3249] dark:text-[#C5D3DD] dark:border-[#3E5B73] dark:hover:bg-[#24405A]'"
            >
              All ({{ berths().length }})
            </button>
            <button
              type="button"
              (click)="statusFilter.set('FREE')"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border"
              [class]="statusFilter() === 'FREE'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-[#3E5B73] border-[#DDE5EA] hover:bg-[#E8EFF3] dark:bg-[#1A3249] dark:text-[#C5D3DD] dark:border-[#3E5B73]'"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
              Free ({{ counts().free }})
            </button>
            <button
              type="button"
              (click)="statusFilter.set('OCCUPIED')"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border"
              [class]="statusFilter() === 'OCCUPIED'
                ? 'bg-amber-600 text-white border-amber-600'
                : 'bg-white text-[#3E5B73] border-[#DDE5EA] hover:bg-[#E8EFF3] dark:bg-[#1A3249] dark:text-[#C5D3DD] dark:border-[#3E5B73]'"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
              Occupied ({{ counts().occupied }})
            </button>
            <button
              type="button"
              (click)="statusFilter.set('MAINTENANCE')"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors border"
              [class]="statusFilter() === 'MAINTENANCE'
                ? 'bg-[#3E5B73] text-white border-[#3E5B73]'
                : 'bg-white text-[#3E5B73] border-[#DDE5EA] hover:bg-[#E8EFF3] dark:bg-[#1A3249] dark:text-[#C5D3DD] dark:border-[#3E5B73]'"
            >
              <span class="w-1.5 h-1.5 rounded-full bg-[#52667A]"></span>
              Maintenance ({{ counts().maintenance }})
            </button>

            <div class="hidden sm:flex items-center border-l border-[#DDE5EA] dark:border-[#3E5B73] pl-2 ml-1 gap-1">
              <button
                type="button"
                (click)="zoomMode.set('fit')"
                class="px-2 py-1 rounded text-[11px] font-mono transition-colors"
                [class]="zoomMode() === 'fit'
                  ? 'bg-[#24405A] text-white dark:bg-[#E8EFF3] dark:text-[#12263A]'
                  : 'text-[#52667A] hover:bg-[#E8EFF3] dark:text-[#9FB3C4] dark:hover:bg-[#24405A]'"
                title="Fit all berths in view"
              >
                Fit
              </button>
              <button
                type="button"
                (click)="zoomMode.set('detail')"
                class="px-2 py-1 rounded text-[11px] font-mono transition-colors"
                [class]="zoomMode() === 'detail'
                  ? 'bg-[#24405A] text-white dark:bg-[#E8EFF3] dark:text-[#12263A]'
                  : 'text-[#52667A] hover:bg-[#E8EFF3] dark:text-[#9FB3C4] dark:hover:bg-[#24405A]'"
                title="Zoom in on the quay"
              >
                Zoom
              </button>
            </div>
          </div>
        </div>
      </div>

      @if (berths().length === 0) {
        <div class="p-10 text-center">
          <p class="text-sm font-semibold text-[#12263A] dark:text-[#F4F8F9]">No berths configured</p>
          <p class="text-xs text-[#52667A] dark:text-[#9FB3C4] mt-1">Add a berth to see the quay layout</p>
        </div>
      } @else {
        <!-- Graphical Terminal SVG Map -->
        <div class="overflow-x-auto bg-[#E8EFF3] dark:bg-[#0B1A28] p-3 sm:p-4">
          <svg
            [attr.viewBox]="'0 0 ' + svgWidth() + ' 340'"
            [class]="zoomMode() === 'detail'
              ? 'w-[1400px] max-w-none h-[330px] rounded-lg border border-[#C5D3DD] dark:border-[#24405A] select-none shadow-inner'
              : 'w-full min-w-[780px] h-[310px] rounded-lg border border-[#C5D3DD] dark:border-[#24405A] select-none shadow-inner'"
            role="img"
            aria-label="Graphical port terminal map showing all berths and docked vessels"
          >
            <defs>
              <pattern id="terminalGrid" width="24" height="24" patternUnits="userSpaceOnUse">
                <path d="M 24 0 L 0 0 0 24" fill="none" stroke="currentColor" stroke-opacity="0.08" stroke-width="1" />
              </pattern>
              <pattern id="maintHatch" width="8" height="8" patternTransform="rotate(45 0 0)" patternUnits="userSpaceOnUse">
                <line x1="0" y1="0" x2="0" y2="8" stroke="#52667A" stroke-width="2" stroke-opacity="0.35" />
              </pattern>
              <linearGradient id="waterGradLight" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#C5D3DD" stop-opacity="0.7" />
                <stop offset="50%" stop-color="#9FB3C4" stop-opacity="0.45" />
                <stop offset="100%" stop-color="#52667A" stop-opacity="0.3" />
              </linearGradient>
            </defs>

            <!-- Terminal Yard Apron (Landside) -->
            <rect x="0" y="0" [attr.width]="svgWidth()" height="132" class="fill-[#F4F8F9] dark:fill-[#12263A]" />
            <rect x="0" y="0" [attr.width]="svgWidth()" height="132" fill="url(#terminalGrid)" class="text-[#52667A]" />

            <!-- Terminal Yard Label & Compass -->
            <text x="20" y="23" class="fill-[#52667A] dark:fill-[#9FB3C4] text-[11px]">
              Terminal apron
            </text>
            <g [attr.transform]="'translate(' + (svgWidth() - 42) + ', 24)'">
              <circle cx="0" cy="0" r="14" class="fill-white/90 dark:fill-[#24405A] stroke-[#9FB3C4] dark:stroke-[#3E5B73]" stroke-width="1" />
              <path d="M 0 -9 L 3 2 L 0 0 L -3 2 Z" class="fill-[#12263A] dark:fill-[#F4F8F9]" />
              <text x="0" y="-11" text-anchor="middle" class="fill-[#3E5B73] dark:fill-[#C5D3DD] text-[8px] font-mono font-bold">N</text>
            </g>

            <!-- Crane Rail Line -->
            <line x1="16" y1="112" [attr.x2]="svgWidth() - 16" y2="112" class="stroke-[#9FB3C4] dark:stroke-[#3E5B73]" stroke-width="1.5" stroke-dasharray="6 4" />

            <!-- Quay Wall -->
            <rect x="0" y="128" [attr.width]="svgWidth()" height="14" class="fill-[#24405A] dark:fill-[#1A3249]" />
            <line x1="0" y1="142" [attr.x2]="svgWidth()" y2="142" class="stroke-[#12263A] dark:stroke-[#52667A]" stroke-width="2" />

            <!-- Harbor Basin Water -->
            <rect x="0" y="142" [attr.width]="svgWidth()" height="198" fill="url(#waterGradLight)" class="dark:opacity-25" />

            <!-- Depth & Shipping Channel Guide -->
            <line x1="20" y1="274" [attr.x2]="svgWidth() - 20" y2="274" class="stroke-[#52667A] dark:stroke-[#3E5B73]" stroke-width="1" stroke-dasharray="4 6" stroke-opacity="0.45" />
            <line x1="20" y1="306" [attr.x2]="svgWidth() - 20" y2="306" class="stroke-[#3E5B73] dark:stroke-[#52667A]" stroke-width="1" stroke-dasharray="10 8" stroke-opacity="0.6" />
            <text x="20" y="325" class="fill-[#52667A] dark:fill-[#9FB3C4] text-[11px]">
              Approach channel
            </text>

            <!-- Berths & Vessels -->
            @for (item of positionedBerths(); track item.berth.id) {
              @let dimmed = statusFilter() !== 'ALL' && !matchesFilter(item.status);
              @let isSelected = selectedBerth()?.id === item.berth.id;
              @let isHovered = hoveredBerthId() === item.berth.id;
              <!-- Each berth is a real button: focusable, operable with Enter
                   or Space, and named for screen readers. Previously these were
                   bare <g> elements with a click handler, so the whole map was
                   unreachable without a mouse. -->
              <g
                class="cursor-pointer transition-opacity duration-150 focus:outline-none"
                [attr.opacity]="dimmed ? 0.25 : 1"
                role="button"
                [attr.tabindex]="dimmed ? -1 : 0"
                [attr.aria-pressed]="isSelected"
                [attr.aria-label]="berthAriaLabel(item)"
                (click)="selectBerth(item.berth.id)"
                (keydown.enter)="selectBerth(item.berth.id)"
                (keydown.space)="$event.preventDefault(); selectBerth(item.berth.id)"
                (focus)="hoveredBerthId.set(item.berth.id)"
                (blur)="hoveredBerthId.set(null)"
                (mouseenter)="hoveredBerthId.set(item.berth.id)"
                (mouseleave)="hoveredBerthId.set(null)"
              >
                <!-- Visible focus ring, drawn inside the SVG so it tracks the slot. -->
                @if (isHovered || isSelected) {
                  <rect
                    [attr.x]="item.x + 2"
                    y="36"
                    [attr.width]="item.width - 4"
                    height="224"
                    rx="8"
                    fill="none"
                    class="stroke-[#12263A] dark:stroke-[#F4F8F9]"
                    [attr.stroke-width]="isSelected ? 2 : 1"
                    [attr.stroke-opacity]="isSelected ? 0.9 : 0.35"
                  />
                }
                <!-- Landside Berth Pad -->
                <rect
                  [attr.x]="item.x + 4"
                  y="38"
                  [attr.width]="item.width - 8"
                  height="82"
                  rx="6"
                  [attr.class]="isSelected
                    ? 'fill-white dark:fill-[#24405A] stroke-[#12263A] dark:stroke-[#F4F8F9]'
                    : isHovered
                      ? 'fill-white dark:fill-[#1A3249] stroke-[#3E5B73] dark:stroke-[#9FB3C4]'
                      : 'fill-[#E8EFF3] dark:fill-[#1A3249] stroke-[#C5D3DD] dark:stroke-[#3E5B73]'"
                  [attr.stroke-width]="isSelected ? 2.5 : isHovered ? 1.75 : 1.25"
                />

                <!-- Berth Code & Status Dot -->
                <text
                  [attr.x]="item.x + 13"
                  y="58"
                  class="fill-[#12263A] dark:fill-[#F4F8F9] text-[13px] font-bold font-mono"
                >
                  {{ item.berth.code }}
                </text>

                <circle
                  [attr.cx]="item.x + item.width - 17"
                  cy="53"
                  r="4.5"
                  [attr.fill]="getStatusColor(item.status)"
                />

                <!-- Berth Specs -->
                <text
                  [attr.x]="item.x + 13"
                  y="75"
                  class="fill-[#3E5B73] dark:fill-[#C5D3DD] text-[10px] font-medium"
                >
                  {{ truncate(item.berth.name, 19) }}
                </text>
                <text
                  [attr.x]="item.x + 13"
                  y="91"
                  class="fill-[#52667A] dark:fill-[#9FB3C4] text-[10px] font-mono"
                >
                  {{ item.berth.length }}m / {{ item.berth.maxDraft }}m / {{ shortCraneLabel(item.berth.craneProfile) }}
                </text>

                <!-- Crane Graphic on Quay -->
                @if (item.berth.craneProfile !== 'NONE') {
                  <g [attr.transform]="'translate(' + (item.centerX - 14) + ', 104)'">
                    <rect x="0" y="0" width="28" height="8" rx="1.5" class="fill-[#24405A] dark:fill-[#9FB3C4]" />
                    <line x1="6" y1="0" x2="10" y2="-9" class="stroke-[#24405A] dark:stroke-[#9FB3C4]" stroke-width="2" />
                    <line x1="22" y1="0" x2="18" y2="-9" class="stroke-[#24405A] dark:stroke-[#9FB3C4]" stroke-width="2" />
                    <line x1="3" y1="-9" x2="25" y2="-9" class="stroke-[#12263A] dark:stroke-[#F4F8F9]" stroke-width="2" />
                  </g>
                }

                <!-- Mooring Bollards on Quay Wall -->
                <circle [attr.cx]="item.x + 14" cy="135" r="2.5" class="fill-[#DDE5EA]" />
                <circle [attr.cx]="item.x + item.width - 14" cy="135" r="2.5" class="fill-[#DDE5EA]" />
                <text [attr.x]="item.centerX" y="138" text-anchor="middle" class="fill-[#C5D3DD] text-[9px] font-mono">
                  {{ item.berth.length }}m
                </text>

                <!-- Waterside Berth Slot -->
                @if (item.status === 'FREE') {
                  <rect
                    [attr.x]="item.x + 8"
                    y="152"
                    [attr.width]="item.width - 16"
                    height="104"
                    rx="8"
                    fill="#22c55e"
                    fill-opacity="0.10"
                    [attr.stroke]="isSelected ? '#15803d' : '#16a34a'"
                    [attr.stroke-width]="isSelected ? 2 : 1.5"
                    stroke-dasharray="5 4"
                  />
                  <text
                    [attr.x]="item.centerX"
                    y="198"
                    text-anchor="middle"
                    class="fill-emerald-700 dark:fill-emerald-300 text-[12px] font-medium"
                  >
                    Available
                  </text>
                  <text
                    [attr.x]="item.centerX"
                    y="214"
                    text-anchor="middle"
                    class="fill-emerald-700/80 dark:fill-emerald-300/80 text-[10px]"
                  >
                    Clear for docking
                  </text>
                } @else if (item.status === 'MAINTENANCE') {
                  <rect
                    [attr.x]="item.x + 8"
                    y="152"
                    [attr.width]="item.width - 16"
                    height="104"
                    rx="8"
                    fill="url(#maintHatch)"
                    [attr.stroke]="isSelected ? '#12263A' : '#52667A'"
                    [attr.stroke-width]="isSelected ? 2 : 1.5"
                  />
                  <text
                    [attr.x]="item.centerX"
                    y="204"
                    text-anchor="middle"
                    class="fill-[#3E5B73] dark:fill-[#C5D3DD] text-[12px] font-medium"
                  >
                    Maintenance
                  </text>
                } @else {
                  <!-- Occupied / Berthed Mooring Zone + Ship Hull Graphic + Photo Badge -->
                  <rect
                    [attr.x]="item.x + 8"
                    y="152"
                    [attr.width]="item.width - 16"
                    height="104"
                    rx="8"
                    [attr.fill]="item.status === 'BERTHED' ? '#22c55e' : '#f59e0b'"
                    fill-opacity="0.12"
                    [attr.stroke]="item.status === 'BERTHED' ? '#16a34a' : '#d97706'"
                    [attr.stroke-width]="isSelected ? 2.25 : 1.5"
                  />

                  <!-- Ship Hull Silhouette -->
                  <g [attr.transform]="'translate(' + (item.x + 14) + ', 162)'">
                    <path
                      [attr.d]="'M 12 0 L ' + (item.width - 44) + ' 0 L ' + (item.width - 28) + ' 20 L ' + (item.width - 44) + ' 40 L 12 40 Q 2 40 2 20 Q 2 0 12 0 Z'"
                      class="fill-[#12263A] dark:fill-[#24405A] stroke-[#F4F8F9] dark:stroke-[#C5D3DD]"
                      stroke-width="1.25"
                    />
                    <!-- Bridge / Superstructure -->
                    <rect x="10" y="8" width="12" height="24" rx="2" class="fill-[#F4F8F9] dark:fill-[#E8EFF3]" />
                    <!-- Cargo Hold / Containers -->
                    <rect x="28" y="8" [attr.width]="Math.max(20, item.width - 84)" height="10" rx="1.5" class="fill-[#52667A]" />
                    <rect x="28" y="22" [attr.width]="Math.max(20, item.width - 84)" height="10" rx="1.5" class="fill-[#9FB3C4]" />
                  </g>

                  <!-- Vessel name and operator. The 38x26 photo thumbnail that
                       used to sit here decoded a 1376x768 / ~850KB JPEG to fill
                       under 1000 pixels, so it read as a smudge while costing a
                       megapixel decode per occupied berth. The photograph still
                       appears in the inspector panel below, at a size where it
                       is actually legible. -->
                  <g [attr.transform]="'translate(' + (item.x + 14) + ', 212)'">
                    <text
                      x="0"
                      y="12"
                      class="fill-[#12263A] dark:fill-[#F4F8F9] text-[12px] font-medium"
                    >
                      {{ truncate(item.berth.currentCall?.vesselName || 'Assigned vessel', 18) }}
                    </text>
                    <text
                      x="0"
                      y="27"
                      class="fill-[#3E5B73] dark:fill-[#9FB3C4] text-[11px]"
                    >
                      {{ item.berth.currentCall?.shippingLineCode || statusLabel(item.status) }}
                    </text>
                  </g>
                }
              </g>
            }
          </svg>
        </div>

        <!-- Selected Berth Inspector Bar -->
        @if (selectedBerth(); as sel) {
          @let selStatus = getEffectiveStatus(sel);
          <div class="px-5 py-4 border-t border-[#DDE5EA] dark:border-[#24405A] bg-[#F4F8F9] dark:bg-[#0B1A28]">
            <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
              <div class="flex items-start gap-4">
                @if (sel.currentCall) {
                  <div class="relative w-24 h-16 rounded-lg overflow-hidden border border-[#C5D3DD] dark:border-[#3E5B73] flex-shrink-0 bg-[#12263A]">
                    <!-- Dimensions are declared so the box reserves its space
                         before the photo arrives (no layout shift), and the
                         decode is kept off the critical path. -->
                    <img
                      [src]="getShipPhoto(sel.currentCall.vesselType)"
                      [alt]="'Photograph of a ' + vesselTypeLabel(sel.currentCall.vesselType)"
                      width="96"
                      height="64"
                      loading="lazy"
                      decoding="async"
                      class="w-full h-full object-cover"
                    />
                    <span class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-black/70 text-white">
                      {{ sel.code }}
                    </span>
                  </div>
                } @else {
                  <div class="w-16 h-16 rounded-lg bg-[#E8EFF3] dark:bg-[#24405A] border border-[#C5D3DD] dark:border-[#3E5B73] flex flex-col items-center justify-center flex-shrink-0 font-mono">
                    <span class="text-sm font-bold text-[#12263A] dark:text-[#F4F8F9]">{{ sel.code }}</span>
                    <span class="text-[9px] text-[#52667A] dark:text-[#9FB3C4]">{{ sel.length }}m</span>
                  </div>
                }

                <div>
                  <div class="flex flex-wrap items-center gap-2">
                    <span class="font-semibold text-sm text-[#12263A] dark:text-[#F4F8F9]">
                      {{ sel.code }} — {{ sel.name }}
                    </span>
                    <span class="px-2 py-0.5 rounded text-[11px] font-mono font-semibold" [class]="getInspectorBadgeClass(selStatus)">
                      {{ statusLabel(selStatus) }}
                    </span>
                  </div>
                  <p class="text-xs text-[#52667A] dark:text-[#9FB3C4] mt-1 font-mono">
                    {{ sel.length }}m / {{ sel.maxDraft }}m draft / {{ craneLabel(sel.craneProfile) }}
                    @if (sel.coordinates) {
                      · ({{ sel.coordinates.lat.toFixed(4) }}, {{ sel.coordinates.lng.toFixed(4) }})
                    }
                  </p>
                  @if (sel.currentCall) {
                    <p class="text-xs text-[#12263A] dark:text-[#E8EFF3] mt-1">
                      Current vessel: <strong>{{ sel.currentCall.vesselName }}</strong>
                      @if (sel.currentCall.shippingLineCode) {
                        <span class="font-mono text-[#52667A] dark:text-[#9FB3C4]"> ({{ sel.currentCall.shippingLineCode }})</span>
                      }
                    </p>
                  }
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-2">
                <a [routerLink]="['/berths', sel.id]" class="btn btn-secondary btn-sm text-xs">
                  View berth
                </a>
                @if (sel.currentCall?.id) {
                  <a [routerLink]="['/vessel-calls', sel.currentCall!.id]" class="btn btn-primary btn-sm text-xs">
                    View call
                  </a>
                } @else if (selStatus === 'FREE') {
                  <a routerLink="/vessel-calls" class="btn btn-primary btn-sm text-xs">
                    Assign vessel
                  </a>
                }
              </div>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class PortBerthMapComponent {
  protected readonly Math = Math;

  berths = input.required<MapBerthItem[]>();
  title = input<string>('Berth map');
  subtitle = input<string>('Select a berth to see its capacity and current vessel');

  berthSelected = output<MapBerthItem>();

  statusFilter = signal<'ALL' | 'FREE' | 'OCCUPIED' | 'MAINTENANCE'>('ALL');
  zoomMode = signal<'fit' | 'detail'>('fit');
  selectedBerthId = signal<string | null>(null);
  hoveredBerthId = signal<string | null>(null);

  totalQuayMeters = computed(() =>
    this.berths().reduce((sum, b) => sum + (b.length || 0), 0)
  );

  counts = computed(() => {
    const list = this.berths();
    let free = 0;
    let occupied = 0;
    let maintenance = 0;
    for (const b of list) {
      const s = this.getEffectiveStatus(b);
      if (s === 'FREE') free++;
      else if (s === 'MAINTENANCE') maintenance++;
      else occupied++;
    }
    return { free, occupied, maintenance };
  });

  private static readonly MAP_PADDING = 16;
  private static readonly MIN_BERTH_WIDTH = 150;

  /**
   * Canvas width. Derived from the per-berth minimum so the slots always fit:
   * the viewBox is sized to the layout, rather than the layout being squeezed
   * into a fixed viewBox.
   */
  svgWidth = computed(() => {
    const n = this.berths().length;
    const padding = PortBerthMapComponent.MAP_PADDING;
    const min = PortBerthMapComponent.MIN_BERTH_WIDTH;
    return Math.max(920, n * min + padding * 2);
  });

  /**
   * Lays berths along the quay with widths proportional to their real length.
   *
   * Applying a `Math.max(150, ...)` floor to each proportional width used to
   * break the layout: the floored widths summed to more than the available
   * space, so with mixed berth lengths the last berth was drawn past the right
   * edge of the viewBox and clipped out of view (6 berths of 400..180m
   * overflowed by 48px). Any width lifted to the minimum is now paid for by
   * redistributing the remaining space across the berths that are above it.
   */
  positionedBerths = computed<PositionedBerth[]>(() => {
    const list = this.berths();
    if (list.length === 0) return [];

    const padding = PortBerthMapComponent.MAP_PADDING;
    const minWidth = PortBerthMapComponent.MIN_BERTH_WIDTH;
    const available = this.svgWidth() - padding * 2;

    const quayLength = (b: MapBerthItem) => Math.max(120, b.length || 200);

    // First pass: ideal proportional widths.
    const totalLength = list.reduce((sum, b) => sum + quayLength(b), 0);
    const widths = list.map((b) => (quayLength(b) / totalLength) * available);

    // Second pass: lift anything under the minimum, then take the deficit back
    // from the berths that still have slack, in proportion to that slack.
    const pinned = widths.map((w) => w < minWidth);
    const deficit = widths.reduce(
      (sum, w, i) => sum + (pinned[i] ? minWidth - w : 0),
      0
    );

    if (deficit > 0) {
      const slack = widths.reduce(
        (sum, w, i) => sum + (pinned[i] ? 0 : w - minWidth),
        0
      );
      for (let i = 0; i < widths.length; i++) {
        if (pinned[i]) {
          widths[i] = minWidth;
        } else if (slack > 0) {
          widths[i] -= deficit * ((widths[i] - minWidth) / slack);
        }
      }
    }

    // Lay out on whole pixels, carrying the rounding error so the final right
    // edge lands exactly on `available` instead of drifting.
    let cursorX = padding;
    return list.map((berth, i) => {
      const isLast = i === list.length - 1;
      const x = Math.round(cursorX);
      const width = isLast
        ? padding + available - x
        : Math.round(cursorX + widths[i]) - x;
      cursorX += widths[i];
      return {
        berth,
        status: this.getEffectiveStatus(berth),
        x,
        width,
        centerX: x + width / 2,
      };
    });
  });

  selectedBerth = computed(() => {
    const id = this.selectedBerthId();
    const list = this.berths();
    if (list.length === 0) return null;
    if (!id) return list[0];
    return list.find((b) => b.id === id) ?? list[0];
  });

  selectBerth(id: string): void {
    this.selectedBerthId.set(id);
    const found = this.berths().find((b) => b.id === id);
    if (found) {
      this.berthSelected.emit(found);
    }
  }

  getEffectiveStatus(berth: MapBerthItem): MapBerthEffectiveStatus {
    if (berth.liveStatus === 'BERTHED') return 'BERTHED';
    if (berth.liveStatus === 'OCCUPIED' || berth.status === 'OCCUPIED') return 'OCCUPIED';
    if (berth.status === 'MAINTENANCE') return 'MAINTENANCE';
    return 'FREE';
  }

  matchesFilter(status: MapBerthEffectiveStatus): boolean {
    const f = this.statusFilter();
    if (f === 'ALL') return true;
    if (f === 'OCCUPIED') return status === 'OCCUPIED' || status === 'BERTHED';
    return status === f;
  }

  getStatusColor(status: MapBerthEffectiveStatus): string {
    switch (status) {
      case 'FREE':
      case 'BERTHED':
        return '#22c55e';
      case 'OCCUPIED':
        return '#f59e0b';
      case 'MAINTENANCE':
      default:
        return '#52667A';
    }
  }

  getInspectorBadgeClass(status: MapBerthEffectiveStatus): string {
    switch (status) {
      case 'FREE':
      case 'BERTHED':
        return 'bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/50';
      case 'OCCUPIED':
        return 'bg-amber-50 text-amber-700 border border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50';
      default:
        return 'bg-[#E8EFF3] text-[#3E5B73] border border-[#DDE5EA] dark:bg-[#24405A] dark:text-[#C5D3DD] dark:border-[#3E5B73]';
    }
  }

  getShipPhoto(type?: VesselType | string): string {
    return getShipMedia(type).src;
  }

  /** Readable vessel-type name, used for the photo's alt text. */
  vesselTypeLabel(type?: VesselType | string): string {
    return getShipMedia(type).label.toLowerCase();
  }

  truncate(value: string, max: number): string {
    return value.length > max ? value.slice(0, max - 1) + '…' : value;
  }

  /** Spoken name for a berth slot, so the map is usable without seeing it. */
  berthAriaLabel(item: PositionedBerth): string {
    const b = item.berth;
    const status = this.statusLabel(item.status);
    const vessel = b.currentCall?.vesselName;
    const parts = [
      `Berth ${b.code}`,
      b.name,
      status,
      vessel ? `occupied by ${vessel}` : null,
      `${b.length} metres, ${b.maxDraft} metre draft`,
    ].filter(Boolean);
    return parts.join(', ');
  }

  /** Compact crane label for the narrow in-map spec line. */
  shortCraneLabel(profile?: string | null): string {
    switch (profile) {
      case 'GANTRY':
        return 'Gantry';
      case 'MOBILE':
        return 'Mobile';
      case 'NONE':
        return 'No crane';
      default:
        return profile || '—';
    }
  }

  /** `GANTRY` reads as `Gantry crane`; `NONE` as `No crane`. */
  craneLabel(profile?: string | null): string {
    switch (profile) {
      case 'GANTRY':
        return 'Gantry crane';
      case 'MOBILE':
        return 'Mobile crane';
      case 'NONE':
        return 'No crane';
      default:
        return profile || '—';
    }
  }

  /** Readable status text, rather than the raw enum. */
  statusLabel(status: MapBerthEffectiveStatus): string {
    switch (status) {
      case 'FREE':
        return 'Available';
      case 'BERTHED':
        return 'Vessel berthed';
      case 'OCCUPIED':
        return 'Occupied';
      default:
        return 'Under maintenance';
    }
  }
}

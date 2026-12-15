import { useId } from 'react';
import { type Design, slot } from './model';
import { Artwork, radius } from './Artwork';
import { t } from './language';
import { cropPath, type Page } from './jobs';
export function Paper({
    d,
    page,
    skip,
    skipped,
    scale = 100,
    highlight,
    dx = 0,
    dy = 0,
    cut = false,
    safe = 0,
    bleed = 0,
    marks = false,
    calibration = false,
    printing = false,
    cache,
}: {
    d: Design;
    page?: Page;
    skip?: (i: number) => void;
    skipped?: Set<number>;
    scale?: number;
    highlight?: string;
    dx?: number;
    dy?: number;
    cut?: boolean;
    safe?: number;
    bleed?: number;
    marks?: boolean;
    calibration?: boolean;
    printing?: boolean;
    cache?: Map<string, string>;
}) {
    const s = d.sheet;
    const id = useId();
    const cells = new Map(page?.map((c) => [c.pos, c.fields]));
    return (
        <div
            className="paper"
            style={{
                aspectRatio: s.w / s.h,
                ...(printing ? { width: s.w / 1000 + 'mm', height: s.h / 1000 + 'mm' } : {}),
            }}
        >
            {!page && !calibration && (
                <svg width="0" height="0" aria-hidden="true">
                    <defs>
                        <g id={id}>
                            <Artwork d={d} />
                        </g>
                    </defs>
                </svg>
            )}
            {calibration && (
                <svg className="marks" viewBox={'0 0 ' + s.w + ' ' + s.h}>
                    <g
                        transform={'translate(' + dx * 1000 + ' ' + dy * 1000 + ') scale(' + scale / 100 + ')'}
                        stroke="black"
                        strokeWidth="160"
                    >
                        <path d="M10000 8000V12000M10000 10000H110000M110000 8000V12000" />
                        <text x="51000" y="8500" fontSize="2900">
                            100 mm
                        </text>
                    </g>
                </svg>
            )}
            {Array.from({ length: s.cols * s.rows }, (_, i) => {
                const { x, y } = slot(s, i),
                    fields = cells.get(i);
                if (printing && !fields && !calibration) return null;
                const style = {
                    left: (((x * scale) / 100 + dx * 1000) / s.w) * 100 + '%',
                    top: (((y * scale) / 100 + dy * 1000) / s.h) * 100 + '%',
                    width: (s.sw / s.w) * scale + '%',
                    height: (s.sh / s.h) * scale + '%',
                    borderRadius: radius(s),
                };
                return (
                    <div
                        key={i}
                        style={style}
                        className={'cell' + (cut || calibration ? ' cut' : '')}
                        data-slot={i}
                        data-problem={!printing && highlight && fields?.index === highlight ? true : undefined}
                    >
                        {calibration ? (
                            <b>+</b>
                        ) : !page ? (
                            <svg
                                className="art"
                                style={{ borderRadius: radius(s) }}
                                viewBox={'0 0 ' + s.sw + ' ' + s.sh}
                            >
                                <use href={'#' + id} />
                            </svg>
                        ) : fields ? (
                            <>
                                {bleed ? (
                                    <div
                                        style={{
                                            position: 'absolute',
                                            inset: '-' + (100 * bleed) / s.sh + '% -' + (100 * bleed) / s.sw + '%',
                                        }}
                                    >
                                        <Artwork d={d} fields={fields} cache={cache} />
                                    </div>
                                ) : (
                                    <Artwork d={d} fields={fields} cache={cache} />
                                )}
                                {(marks || (!printing && safe > 0)) && (
                                    <svg
                                        style={{
                                            position: 'absolute',
                                            inset: 0,
                                            width: '100%',
                                            height: '100%',
                                            overflow: 'visible',
                                            pointerEvents: 'none',
                                        }}
                                        viewBox={'0 0 ' + s.sw + ' ' + s.sh}
                                    >
                                        {marks && (
                                            <path d={cropPath(s, bleed)} stroke="#111" strokeWidth="100" fill="none" />
                                        )}
                                        {!printing && safe > 0 && (
                                            <rect
                                                x={safe}
                                                y={safe}
                                                rx={s.shape === 'circle' ? s.sw / 2 : 0}
                                                width={Math.max(0, s.sw - 2 * safe)}
                                                height={Math.max(0, s.sh - 2 * safe)}
                                                stroke="#d35400"
                                                strokeDasharray="600 400"
                                                strokeWidth="150"
                                                fill="none"
                                            />
                                        )}
                                    </svg>
                                )}
                            </>
                        ) : null}
                        {skip && (
                            <button aria-label={t('Skip position') + ' ' + (i + 1)} onClick={() => skip(i)}>
                                {skipped?.has(i) ? '×' : ''}
                            </button>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

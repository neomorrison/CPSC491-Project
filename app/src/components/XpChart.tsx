import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';

import {
  HISTORY_RANGES,
  daysBetween,
  formatCount,
  formatDay,
  labelWidth,
  nearestIndex,
  xpGained,
  xpScale,
  xpSummary,
} from '../lib/progressHistory';
import type { HistoryRange, XpPoint } from '../lib/progressHistory';

const HEIGHT = 190;
const TOP = 22; // room for the total above the last point
const BOTTOM = 24; // room for the dates
const RIGHT = 8;

type XpChartProps = {
  points: XpPoint[];
  range: HistoryRange;
  today: string;
};

// Total XP as a line. Tap or drag on it to read one day.
export default function XpChart({ points, range, today }: XpChartProps) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);

  if (points.length === 0) return null;

  const scale = xpScale(points);
  const left = Math.max(...scale.ticks.map(tick => labelWidth(formatCount(tick)))) + 8;
  const plotWidth = Math.max(0, width - left - RIGHT);
  const plotHeight = HEIGHT - TOP - BOTTOM;
  const last = points.length - 1;
  const totalDays = Math.max(1, daysBetween(points[0].date, points[last].date));

  const xs = points.map(
    point => left + (daysBetween(points[0].date, point.date) / totalDays) * plotWidth
  );
  const yFor = (value: number) =>
    TOP + plotHeight - ((value - scale.min) / (scale.max - scale.min)) * plotHeight;
  const path = points
    .map((point, index) => `${index === 0 ? 'M' : 'L'}${xs[index].toFixed(1)} ${yFor(point.total).toFixed(1)}`)
    .join(' ');

  // the points can change under a selection when the XP is loaded again
  const active = selected !== null && selected <= last ? selected : null;
  const picked = active === null ? null : points[active];
  const gained = xpGained(points);
  const phrase = HISTORY_RANGES.find(item => item.id === range)?.phrase ?? '';
  const firstLabel = formatDay(points[0].date, today);
  const middle = Math.round(last / 2);
  const middleLabel = formatDay(points[middle].date, today);
  // dates from another year are longer, so check the middle one fits between the two ends
  const showMiddle =
    last >= 4 &&
    left + labelWidth(firstLabel) + 8 < xs[middle] - labelWidth(middleLabel) / 2 &&
    xs[middle] + labelWidth(middleLabel) / 2 + 8 < width - RIGHT - labelWidth('Today');
  const totalLabel = `${formatCount(points[last].total)} XP`;

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={xpSummary(points, range, today)}
      style={styles.chart}
    >
      <View>
        <Text style={styles.value}>
          {picked
            ? `${formatCount(picked.total)} XP`
            : `${gained > 0 ? '+' : ''}${formatCount(gained)} XP`}
        </Text>
        <Text style={styles.caption}>
          {picked
            ? `total on ${formatDay(picked.date, today)}`
            : phrase}
        </Text>
      </View>

      <View
        style={styles.plot}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={event => setSelected(nearestIndex(xs, event.nativeEvent.locationX))}
        onResponderMove={event => setSelected(nearestIndex(xs, event.nativeEvent.locationX))}
      >
        {width > 0 && (
          // the touches belong to the View, so locationX is always measured from its left edge
          <View style={styles.drawing}>
            <Svg width={width} height={HEIGHT}>
              {scale.ticks.map(tick => (
                <Line
                  key={tick}
                  x1={left}
                  x2={width - RIGHT}
                  y1={yFor(tick)}
                  y2={yFor(tick)}
                  stroke="#E3EAEA"
                  strokeWidth={1}
                />
              ))}
              {scale.ticks.map(tick => (
                <SvgText
                  key={`label-${tick}`}
                  x={left - 8}
                  y={yFor(tick) + 4}
                  textAnchor="end"
                  fontFamily="Inter_400Regular"
                  fontSize={11}
                  fill="#526666"
                >
                  {formatCount(tick)}
                </SvgText>
              ))}

              {active !== null && (
                <Line
                  x1={xs[active]}
                  x2={xs[active]}
                  y1={TOP}
                  y2={TOP + plotHeight}
                  stroke="#8FA3A3"
                  strokeWidth={1}
                />
              )}

              {/* keeps a gridline from running through the total */}
              {active === null && (
                <Rect
                  x={width - RIGHT - labelWidth(totalLabel) - 10}
                  y={yFor(points[last].total) - 21}
                  width={labelWidth(totalLabel) + 12}
                  height={14}
                  fill="#FFFFFF"
                />
              )}

              <Path
                d={path}
                fill="none"
                stroke="#E8742B"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <Circle
                cx={xs[active ?? last]}
                cy={yFor(points[active ?? last].total)}
                r={5}
                fill="#E8742B"
                stroke="#FFFFFF"
                strokeWidth={2}
              />
              {active === null && (
                <SvgText
                  x={width - RIGHT}
                  y={yFor(points[last].total) - 10}
                  textAnchor="end"
                  fontFamily="Inter_600SemiBold"
                  fontSize={12}
                  fill="#203535"
                >
                  {totalLabel}
                </SvgText>
              )}

              <SvgText
                x={left}
                y={HEIGHT - 6}
                fontFamily="Inter_400Regular"
                fontSize={11}
                fill="#526666"
              >
                {firstLabel}
              </SvgText>
              {showMiddle && (
                <SvgText
                  x={xs[middle]}
                  y={HEIGHT - 6}
                  textAnchor="middle"
                  fontFamily="Inter_400Regular"
                  fontSize={11}
                  fill="#526666"
                >
                  {middleLabel}
                </SvgText>
              )}
              <SvgText
                x={width - RIGHT}
                y={HEIGHT - 6}
                textAnchor="end"
                fontFamily="Inter_400Regular"
                fontSize={11}
                fill="#526666"
              >
                Today
              </SvgText>
            </Svg>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chart: {
    gap: 8,
  },
  value: {
    fontFamily: 'Inter_700Bold',
    fontSize: 22,
    color: '#203535',
  },
  caption: {
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
    color: '#526666',
  },
  plot: {
    height: HEIGHT,
    width: '100%',
  },
  drawing: {
    pointerEvents: 'none',
  },
});

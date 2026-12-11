'use strict';

const fs = require('fs');
const path = require('path');
const lib = require('./learn-lib');

const worked = lib.worked;
const practice = lib.practice;
const formulas = lib.formulas;
const watch = lib.watch;

function idea(paragraphs) {
  return '<h2>The idea</h2>\n' + paragraphs.map(function (p) { return '<p>' + p + '</p>'; }).join('\n');
}

const units = [
  {
    id: '01-safety',
    file: '01-safety.html',
    title: 'Safety and tools',
    short: 'Safety',
    blurb: 'Stay on a battery or USB supply. Know the few tools this course uses.',
    html: idea([
      'Every circuit in this course runs from a 9 V battery or a USB 5 V supply. That is enough voltage to learn the laws, and it is the range where a slip is a hot resistor rather than a stopped heart. Wall power is a different trade. In North America the outlet is about 120 V. In much of the rest of the world it is about 230 V. Both can kill. Do not probe an outlet, and do not open a power supply to see what is inside.',
      'Low voltage is not a promise that nothing gets hot. Current is what heats a wire. A car battery is only about 12 V, and it can weld a wrench across its terminals. A 9 V battery cannot do that through dry skin, but a dead short still cooks the battery and anything thin you used as the short. USB ports are supposed to fold back or trip a fuse, often around half an amp. Do not count on being the thing that opens.',
      'Capacitors store charge after you disconnect the supply. A small lab capacitor is not a mains hazard, and it can still spark. Big electrolytics in discarded equipment are not lab capacitors. Leave those boxes closed. Polarity matters: the stripe on an aluminum electrolytic marks the negative lead, and reversing it can make the can vent. The flat spot and short lead on a typical LED mark the cathode, the negative side.',
      'You need a breadboard, jumper wire, a mixed pack of resistors, a few LEDs, and a multimeter that can read voltage, current, and resistance. Side cutters are for leads, not for fingernails. A soldering iron can wait. When you do solder, the tip is several hundred degrees, clipped leads fly, and leaded solder belongs off your hands and out of your mouth. Glasses on.'
    ]) +
    '<h2>Key rules</h2>\n' +
    formulas([
      ['Power off before you move a wire', 'One change at a time'],
      ['I = V / R', 'A short is a tiny R, so I tries to be huge'],
      ['E = ½ C V²', 'Energy stored in a capacitor'],
      ['Stripe = negative', 'Aluminum electrolytic capacitors']
    ]) +
    lib.safetyFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A USB supply is 5 V. The wire you accidentally lay across its output has about 0.2 Ω of resistance. What current does Ohm’s law ask for?',
      [
        'Write the law for current: I = V / R.',
        'Substitute the numbers you have: I = 5 / 0.2.',
        '5 / 0.2 = 25, so the law asks for 25 A.',
        'A USB port will not sit there and deliver 25 A. It will sag, shut down, or open a fuse. The lesson is which part becomes the fuse. Do not let that part be a strand of wire in your hand, or the port itself if you can avoid it.'
      ],
      '25 A is what the resistance would allow. Do not short the port. The supply should give up before the wire does, and you should not test that.') +
    worked(2,
      'A 1000 µF capacitor sits at 25 V after you disconnect a small lab supply. How much energy is in it, and what do you do before you grab the leads?',
      [
        'Convert the capacitance: 1000 µF = 0.001 F. 25 V stays 25 V.',
        'Energy is E = ½ C V².',
        'V² = 625. Then ½ × 0.001 × 625 = 0.3125 J.',
        'A third of a joule is a small spark, not a chest current, and it is still enough to surprise you and to pit a probe tip. Measure the voltage. If it is not near zero, discharge it through a resistor (1 kΩ, rated a watt or more, is a reasonable lab choice for a part this size), then measure again.'
      ],
      '0.3125 J. Treat it as charged until a meter says otherwise.') +
    worked(3,
      'You put a 10 Ω resistor across a fresh 9 V battery because you want “a little load.” What do the numbers say?',
      [
        'Current: I = 9 / 10 = 0.9 A.',
        'Power in the resistor: P = I V = 0.9 × 9 = 8.1 W. The same number is V² / R = 81 / 10 = 8.1 W.',
        'A common quarter-watt resistor is a small cylinder. 8.1 W is about thirty times its rating. It will smoke. The battery will sag and get hot.',
        'The fix is a larger resistance, which is the whole of the next two units. For a quick check that a 9 V battery is alive, use the meter’s voltage range, not a low-value resistor.'
      ],
      '0.9 A and 8.1 W. That resistor is the wrong part for a continuous load.') +
    '<h2>Practice</h2>\n<p>Answer it yourself, then open the solution.</p>\n' +
    practice(1,
      'A friend says a car battery is safe to short “because it is only 12 volts.” What is wrong with that sentence?',
      '<p>The voltage is low compared with a wall outlet. The available current is not low. A car battery can deliver hundreds of amps into a wrench, a ring, or a thin wire. The metal heats, welds, and burns. Low voltage never meant unlimited short-circuit current.</p>') +
    practice(2,
      'You unplug a thrift-store amplifier and want to look at the circuit board. Is that a project for this course?',
      '<p>No. Unplugging it does not empty the capacitors on the mains side, and 120 V or 230 V wiring is still in the box. Leave the cover on. This course never opens line-powered equipment.</p>') +
    practice(3,
      'An aluminum electrolytic has a stripe along one lead. You wire that lead to the positive rail. What should you expect?',
      '<p>The stripe marks the negative lead. Reversed, the part can heat, vent electrolyte, or pop. Pull the power, wait, confirm it is discharged, and turn it around before you try again.</p>') +
    watch([
      'Power off before you rearrange the breadboard. Then power on and look, once.',
      'If a part is too hot to touch a second after power-up, turn it off. The smell of burnt resistor is the lab telling you the power number was too big.',
      'Glasses when you clip leads. A cut lead is a tiny spring.'
    ])
  },
  {
    id: '02-ohm',
    file: '02-ohm.html',
    title: 'Voltage, current, and Ohm’s law',
    short: 'Ohm’s law',
    blurb: 'Volts, amps, ohms, and the one equation that ties them together.',
    html: idea([
      'Voltage is the push, in volts (V). Current is the flow of charge, in amperes (A). Resistance is how hard the part resists that flow, in ohms (Ω). Ohm’s law says the three are one fact: the push equals the flow times the opposition.',
      'A milliamp is a thousandth of an amp, so 19.1 mA is 0.0191 A. A kilohm is a thousand ohms, so 2.2 kΩ is 2200 Ω. The law does not care which prefix you like. It cares that the numbers you multiply are in amps, volts, and ohms. Convert first, then compute, then convert back to a friendly prefix.',
      'The law is for the voltage across that resistor and the current through that same resistor. It is not the voltage of some other node, and it is not the current in a different branch. Draw the part, mark V across it and I through it, and then pick the form of the law that has the unknown alone.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['V = I R', 'Ohm’s law'],
      ['I = V / R', 'Current, when you know push and opposition'],
      ['R = V / I', 'Resistance, from a measured drop and current'],
      ['1 mA = 0.001 A', '1 kΩ = 1000 Ω, 1 mV = 0.001 V']
    ]) +
    lib.seriesFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A 9 V battery is across a single 470 Ω resistor. What is the current?',
      [
        'One resistor takes the whole battery voltage, so V = 9 V and R = 470 Ω.',
        'Current is the unknown. Use I = V / R.',
        'I = 9 / 470 = 0.01915 A.',
        '0.01915 A × 1000 = 19.1 mA, to three significant figures.'
      ],
      '19.1 mA (0.0191 A).') +
    worked(2,
      'A part must drop 3.3 V while 15 mA flows through it. What resistance does that?',
      [
        'Convert the current before you divide: 15 mA = 0.015 A.',
        'Resistance is the unknown. Use R = V / I.',
        'R = 3.3 / 0.015 = 220 Ω.',
        '220 Ω is a standard value, so you can use it as calculated. If the current had not landed on a standard value, you would pick the nearest value and then recompute I.'
      ],
      '220 Ω.') +
    worked(3,
      'A 2.2 kΩ resistor has 12 V across it. Find the current in milliamps.',
      [
        'Convert the resistance: 2.2 kΩ = 2200 Ω.',
        'I = V / R = 12 / 2200 = 0.005455 A.',
        'In milliamps: 0.005455 × 1000 = 5.45 mA.'
      ],
      '5.45 mA.') +
    worked(4,
      'A meter reads 48 mV across a 10 Ω shunt resistor. How much current is flowing through the shunt?',
      [
        'The voltage across the shunt is 48 mV = 0.048 V. The resistance of that same part is 10 Ω.',
        'I = V / R = 0.048 / 10 = 0.0048 A.',
        '0.0048 A = 4.8 mA.',
        'This is how a meter measures current: it measures a small voltage across a known, small resistor, then applies Ohm’s law. You will use the meter itself in the bench unit. The arithmetic is the same.'
      ],
      '4.8 mA.') +
    '<h2>Practice</h2>\n' +
    practice(1, '5 V across 1 kΩ. Find the current.',
      '<p>1 kΩ = 1000 Ω. I = 5 / 1000 = 0.005 A = 5 mA.</p>') +
    practice(2, '20 mA flows through 330 Ω. Find the voltage across the resistor.',
      '<p>20 mA = 0.020 A. V = I R = 0.020 × 330 = 6.6 V.</p>') +
    practice(3, 'A 9 V drop drives 18 mA. Find the resistance.',
      '<p>18 mA = 0.018 A. R = V / I = 9 / 0.018 = 500 Ω.</p>') +
    practice(4, '3.3 V across 10 kΩ. Find the current in milliamps.',
      '<p>10 kΩ = 10000 Ω. I = 3.3 / 10000 = 0.00033 A = 0.33 mA.</p>') +
    watch([
      'If the current comes out in the tens of amps on a battery circuit, you probably forgot to convert kilohms to ohms.',
      'V, I, and R in the formula all belong to the same part.',
      'Three significant figures is enough for resistor math. The parts themselves are often ±5%.'
    ])
  },
  {
    id: '03-power',
    file: '03-power.html',
    title: 'Power',
    short: 'Power',
    blurb: 'Watts, resistor ratings, and why a mathematically correct resistor can still burn.',
    html: idea([
      'Power is the rate of energy, in watts (W). In a resistor, electrical power becomes heat. The rating printed in a catalog, often ¼ W for the little beige cylinders, is how much heat the part can shed without cooking itself. Being under the rating is the minimum. A part run at its full rating stays hot. A practical habit is to keep continuous dissipation under about half the rating, and to use a larger body when you cannot.',
      'Any one of the three power formulas will do, because Ohm’s law lets you trade V, I, and R. Pick the pair you already know. Then ask a separate question: is this wattage a polite request to a quarter-watt part, or an insult?'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['P = I V', 'Power from current and voltage'],
      ['P = I² R', 'Same fact, when you know current and resistance'],
      ['P = V² / R', 'Same fact, when you know voltage and resistance'],
      ['¼ W = 0.25 W', 'A common small-resistor rating, not a goal']
    ]) +
    lib.seriesFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'The 470 Ω resistor from the last unit still has 9 V across it. How much power does it turn into heat, and is a ¼ W part a good choice if it stays on?',
      [
        'You know V and R, so P = V² / R is the short path.',
        'V² = 81. P = 81 / 470 = 0.172 W.',
        'Check it the other way. I was 0.01915 A, and P = I V = 0.01915 × 9 = 0.172 W. Same number.',
        'A ¼ W part is rated 0.25 W. 0.172 / 0.25 is about 69% of the rating. It will run hot. Electrically it is under the catalog rating. For something that stays powered, use a ½ W resistor, or raise the resistance until the power falls.'
      ],
      '0.172 W. A ¼ W part is under its rating and still a poor continuous choice.') +
    worked(2,
      'You need to drop 5 V. A 100 Ω resistor is in the drawer, rated ¼ W. Also a 220 Ω of the same rating. Which one can stay connected?',
      [
        'For 100 Ω: P = V² / R = 25 / 100 = 0.25 W. That is the entire rating, not half of it. It will run at the limit.',
        'For 220 Ω: P = 25 / 220 = 0.114 W. That is under half of 0.25 W.',
        'The 100 Ω part is the wrong continuous choice. The 220 Ω part is comfortable. If the circuit actually required the current of the 100 Ω part (I = 5 / 100 = 50 mA), you would keep 100 Ω and buy a ½ W or 1 W body.'
      ],
      '100 Ω dissipates 0.25 W, right at the rating. 220 Ω dissipates 0.114 W and is the one to leave on.') +
    worked(3,
      '12 V across 1 kΩ. Find the power and compare it with ¼ W.',
      [
        '1 kΩ = 1000 Ω.',
        'P = V² / R = 144 / 1000 = 0.144 W.',
        'Half of ¼ W is 0.125 W. 0.144 W is a little over that habit and well under 0.25 W. A ¼ W part will survive and run warm. If the enclosure is closed and hot already, step up to ½ W.'
      ],
      '0.144 W. Acceptable for a ¼ W part, warm if it stays on.') +
    '<h2>Practice</h2>\n' +
    practice(1, '10 V at 50 mA. Find the power.',
      '<p>50 mA = 0.05 A. P = I V = 0.05 × 10 = 0.5 W. A ¼ W resistor cannot be this part. Use at least a 1 W resistor.</p>') +
    practice(2, '15 V across 2.2 kΩ. Find the power.',
      '<p>2.2 kΩ = 2200 Ω. P = V² / R = 225 / 2200 = 0.102 W. Fine for a ¼ W part.</p>') +
    practice(3, '9 V across 100 Ω, continuously. What rating do you buy?',
      '<p>P = 81 / 100 = 0.81 W. A 1 W part is barely above the dissipation, so buy a 2 W resistor and give it air.</p>') +
    watch([
      'P = I V, P = I² R, and P = V² / R must agree. If they do not, a conversion is wrong.',
      'The rating is a thermal limit. A correct resistance can still be the wrong package.',
      'Quarter-watt is 0.25 W, not 0.25 mW.'
    ])
  },
  {
    id: '04-series-parallel',
    file: '04-series-parallel.html',
    title: 'Series and parallel',
    short: 'Series and parallel',
    blurb: 'One path, or several. How resistance, current, and voltage behave in each.',
    html: idea([
      'Two parts are in series when the only way through one is through the other. They share one current. Their voltages add, and so do their resistances. Break the chain anywhere and the current in the whole chain stops.',
      'Two parts are in parallel when each has its own path between the same two nodes. They share one voltage. Their currents add. The combined resistance is smaller than the smallest branch, because you added a path, not an obstacle. For two resistors the product-over-sum formula is the quick one. For more than two, add the reciprocals.',
      'A mixed circuit is just those two facts, applied to a chunk at a time. Collapse the parallel pieces into one resistor, then add the series pieces. Do not collapse a part until you know which kind of connection it really is.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['Rseries = R1 + R2 + …', 'Series resistances add'],
      ['Iseries is the same in each part', 'One path, one current'],
      ['1 / Rparallel = 1/R1 + 1/R2 + …', 'Parallel: add the reciprocals'],
      ['Rparallel = R1 R2 / (R1 + R2)', 'Two resistors only'],
      ['Vparallel is the same on each branch', 'Currents add']
    ]) +
    lib.seriesFigure() +
    lib.parallelFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      '1 kΩ and 2.2 kΩ are in series on a 9 V battery. Find the current and the voltage across each resistor.',
      [
        'Series resistances add: 1000 + 2200 = 3200 Ω = 3.2 kΩ.',
        'One current: I = 9 / 3200 = 0.0028125 A = 2.81 mA.',
        'Voltage follows the resistance, because the current is shared. V1 = I × 1000 = 2.81 V. V2 = I × 2200 = 6.19 V.',
        'Check: 2.81 + 6.19 = 9.00 V. The drops use up the battery. That check is Kirchhoff’s voltage law, which gets its own unit next but is already doing work here.'
      ],
      '3.2 kΩ total, 2.81 mA, 2.81 V on the 1 kΩ, 6.19 V on the 2.2 kΩ.') +
    worked(2,
      'Two 1 kΩ resistors are in parallel. What is the combination?',
      [
        'Each branch is the same, so the combination is half of one of them.',
        'Product over sum: (1000 × 1000) / (1000 + 1000) = 1,000,000 / 2000 = 500 Ω.',
        'The battery, whatever it is, now sees an easier path than a single 1 kΩ. Current from the source doubles compared with one resistor, and each branch still carries the current of a lone 1 kΩ at that voltage.'
      ],
      '500 Ω.') +
    worked(3,
      'Three 10 kΩ resistors are in parallel. Find the combination.',
      [
        'Reciprocals: 1/R = 1/10000 + 1/10000 + 1/10000 = 3/10000.',
        'R = 10000 / 3 = 3333 Ω = 3.33 kΩ.',
        'Equal resistors in parallel: divide one of them by the count. Three equal parts give a third of one part. That shortcut fails as soon as the values differ.'
      ],
      '3.33 kΩ.') +
    worked(4,
      'A 2 kΩ resistor is in series with a parallel pair of 2 kΩ resistors. The whole network is on 9 V. Find the source current, the drop on the series resistor, and the current in each parallel branch.',
      [
        'Collapse the parallel pair first. Two equal 2 kΩ branches make 1 kΩ.',
        'That 1 kΩ is in series with the remaining 2 kΩ, so the source sees 3 kΩ.',
        'Source current: I = 9 / 3000 = 0.003 A = 3 mA. That entire 3 mA goes through the series 2 kΩ.',
        'Drop on the series resistor: V = 0.003 × 2000 = 6 V. The parallel pair then has 9 − 6 = 3 V across it.',
        'Each parallel branch: I = 3 / 2000 = 0.0015 A = 1.5 mA. The two branch currents add to 3 mA, which matches the series current.'
      ],
      '3 mA from the source, 6 V across the series resistor, 1.5 mA in each parallel branch.') +
    '<h2>Practice</h2>\n' +
    practice(1, 'Three 330 Ω resistors in series. Find the total.',
      '<p>Series values add: 330 + 330 + 330 = 990 Ω.</p>') +
    practice(2, '2 kΩ in parallel with 2 kΩ. Find the combination.',
      '<p>Equal pair: half of one of them, 1 kΩ. Product over sum gives the same: (2000 × 2000) / 4000 = 1 kΩ.</p>') +
    practice(3, '100 Ω in series with 200 Ω, on 12 V. Find the current and each drop.',
      '<p>Total 300 Ω. I = 12 / 300 = 0.04 A = 40 mA. The 100 Ω drops 0.04 × 100 = 4 V. The 200 Ω drops 8 V. 4 + 8 = 12.</p>') +
    practice(4, '4.7 kΩ in parallel with 10 kΩ. Find the combination to three figures, in kilohms.',
      '<p>R = (4700 × 10000) / (4700 + 10000) = 47,000,000 / 14,700 = 3197 Ω = 3.20 kΩ.</p>') +
    watch([
      'Adding parallel resistors as if they were series makes the total too big. Parallel total is smaller than the smallest branch.',
      'The voltage-divider feeling in a series chain is real: the larger resistor gets the larger share of the voltage, in proportion.',
      'Collapse a mixed network from the inside. Parallel chunks first, when they are clearly across the same two nodes.'
    ])
  },
  {
    id: '05-dividers',
    file: '05-dividers.html',
    title: 'Voltage dividers',
    short: 'Dividers',
    blurb: 'Two resistors make a fraction of the supply. A load changes the fraction.',
    html: idea([
      'A series pair is already a divider. The voltage splits in proportion to the resistances. Call the top resistor R1 (from the supply to the output) and the bottom resistor R2 (from the output to ground). The open-circuit output is the fraction of the supply that sits on R2.',
      '“Open-circuit” is the whole catch. The moment something else draws current from the output, that something is in parallel with R2. R2 gets smaller, the fraction shrinks, and the output sags. A stiff divider spends about ten times as much current in the two resistors as the load will borrow. That is a habit, not a law. If the load current is unknown or large, a divider is the wrong tool and you want a regulator.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['Vout = Vin × R2 / (R1 + R2)', 'R2 is the bottom resistor, to ground'],
      ['Idivider = Vin / (R1 + R2)', 'Current in an unloaded divider'],
      ['R2 becomes R2 || Rload', 'A load on the output sags Vout']
    ]) +
    lib.dividerFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'Vin is 9 V. R1 and R2 are both 10 kΩ. Find Vout and the current the divider draws from the battery, with nothing else attached.',
      [
        'Equal resistors split the voltage in half: Vout = 9 × 10 / (10 + 10) = 4.5 V.',
        'The two resistors in series are 20 kΩ. I = 9 / 20000 = 0.00045 A = 0.45 mA.',
        'That 0.45 mA flows through both resistors. It is the price of the 4.5 V tap. A pair of 100 kΩ resistors would make the same voltage and draw a tenth of the current, and it would sag more easily when loaded.'
      ],
      '4.5 V at the tap, 0.45 mA from the battery.') +
    worked(2,
      'Vin is 5 V, R1 is 2 kΩ on top, R2 is 3 kΩ on the bottom. Find the unloaded output.',
      [
        'Vout = 5 × 3 / (2 + 3) = 5 × 3/5 = 3 V.',
        'The bottom resistor is the larger share, so the output sits closer to the supply than to ground. 3 V out of 5 V matches a 3-out-of-5 share of the resistance.'
      ],
      '3 V.') +
    worked(3,
      'The same 5 V divider (2 kΩ on top, 3 kΩ on the bottom) now feeds a 3 kΩ load from the output to ground. Find the loaded output.',
      [
        'The load is in parallel with R2. R2 || RL = 3 kΩ || 3 kΩ = 1.5 kΩ.',
        'The top resistor is still 2 kΩ. The new fraction uses 1.5 kΩ on the bottom: Vout = 5 × 1.5 / (2 + 1.5) = 5 × 1.5 / 3.5 = 2.14 V.',
        'Unloaded, this tap was 3 V. The load pulled it down by almost a volt. If the circuit needed a steady 3 V, this divider is too weak for a 3 kΩ load. Lower both divider resistors by about ten (200 Ω and 300 Ω) and the sag shrinks, at the cost of more battery current. Or stop using a divider and regulate.'
      ],
      '2.14 V. The unloaded 3 V does not survive this load.') +
    '<h2>Practice</h2>\n' +
    practice(1, '12 V supply, 30 kΩ on top, 10 kΩ on the bottom, unloaded. Find Vout.',
      '<p>Vout = 12 × 10 / (30 + 10) = 12 × 10/40 = 3 V.</p>') +
    practice(2, 'A 3.3 V supply and two equal resistors. Find the unloaded midpoint.',
      '<p>Equal resistors split in half: 3.3 / 2 = 1.65 V.</p>') +
    practice(3, 'You want about 1.1 V from 3.3 V, unloaded. Pick a simple top and bottom.',
      '<p>1.1 / 3.3 = 1/3, so R2 should be one third of the total. R1 = 2 kΩ on top and R2 = 1 kΩ on the bottom: Vout = 3.3 × 1 / 3 = 1.1 V.</p>') +
    watch([
      'R2 is the bottom, the one tied to ground. Swapping the labels swaps the voltage.',
      'A divider is not a power supply. If the load current is comparable to the divider current, compute the parallel combination or pick another circuit.',
      'The formula gives the unloaded voltage. Say “unloaded” out loud when you use it.'
    ])
  },
  {
    id: '06-kirchhoff',
    file: '06-kirchhoff.html',
    title: 'Kirchhoff’s laws',
    short: 'Kirchhoff',
    blurb: 'Current is conserved at a node. Voltage is conserved around a loop.',
    html: idea([
      'Kirchhoff’s current law is bookkeeping for charge. At a node, charge does not pile up. The currents arriving equal the currents leaving. If you assign a sign, “in” positive and “out” negative, the signed sum is zero. Pick one version and stick to it on that node.',
      'Kirchhoff’s voltage law is bookkeeping for energy. Walk around a closed loop and you must come back to the same voltage. Rises and drops sum to zero. In a single loop with one battery, the resistor drops add up to the battery voltage. You already used that check in the series unit. Name it, because the same rule is what makes a multi-resistor loop solvable.',
      'This unit stays with one node or one loop at a time. Mesh equations with two unknown currents are the same two laws written twice. They can wait until these sums feel automatic.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['Σ I in = Σ I out', 'Current law at a node'],
      ['Σ V around a loop = 0', 'Voltage law'],
      ['Vbattery = V1 + V2 + V3', 'One source, one series loop']
    ]) +
    lib.seriesFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A node has 10 mA arriving from the supply. One leaving branch carries 4 mA. The only other branch leaves the node too. What does it carry?',
      [
        'Current in equals current out.',
        '10 mA in. 4 mA already accounted for, leaving.',
        'The remaining leaving current is 10 − 4 = 6 mA.',
        'If a later measurement says that third branch is 6 mA entering the node, the drawing or the meter lead is backwards. The arithmetic of the law is not optional.'
      ],
      '6 mA leaving the node.') +
    worked(2,
      'A 9 V battery and two resistors are one loop. The drop on the first resistor is 2 V. What is the drop on the second?',
      [
        'One loop, one source. The drops sum to the source.',
        '9 = 2 + V2.',
        'V2 = 7 V.',
        'You do not need the resistor values if the drops are what you were asked for. If you also knew the current, Ohm’s law would hand you the resistances. The voltage law itself is only the sum.'
      ],
      '7 V.') +
    worked(3,
      'A 12 V supply feeds 100 Ω, 220 Ω, and 180 Ω in series. Find the current and each drop, and show that the drops close the loop.',
      [
        'One path, so add the resistances: 100 + 220 + 180 = 500 Ω.',
        'I = 12 / 500 = 0.024 A = 24 mA. That current is the same in all three.',
        'Drops: 0.024 × 100 = 2.4 V. 0.024 × 220 = 5.28 V. 0.024 × 180 = 4.32 V.',
        'Sum: 2.4 + 5.28 + 4.32 = 12.00 V. The loop closes. If the sum had been 11.2 V, one of the multiplications would be wrong.'
      ],
      '24 mA, then 2.4 V, 5.28 V, and 4.32 V. They add to 12 V.') +
    worked(4,
      'Three branches leave a node, and one wire arrives. The arriving current is 12 mA. Two of the leaving branches measure 5 mA and 2 mA. Find the third leaving current.',
      [
        'Everything that arrives has to leave. There is no fourth path in the problem.',
        '12 = 5 + 2 + I3.',
        'I3 = 5 mA, leaving.',
        'A common slip is to add the known currents to the incoming current and call the result 19 mA. That treats leaving currents as if they were also arriving. Draw arrows. Then add only the arrows that point the same way.'
      ],
      '5 mA leaving.') +
    '<h2>Practice</h2>\n' +
    practice(1, '8 mA enters a node. 3 mA and 1 mA leave on two branches. What does the third branch do?',
      '<p>8 = 3 + 1 + I3, so I3 = 4 mA leaving.</p>') +
    practice(2, 'A 6 V battery, one loop, two resistors. One drop is 1.5 V. Find the other.',
      '<p>The drops sum to the battery: 6 − 1.5 = 4.5 V.</p>') +
    practice(3, 'A 5 V loop has 1 kΩ and 1.5 kΩ in series. Find the current and both drops.',
      '<p>Total 2.5 kΩ = 2500 Ω. I = 5 / 2500 = 0.002 A = 2 mA. The 1 kΩ drops 2 V. The 1.5 kΩ drops 3 V. 2 + 3 = 5.</p>') +
    watch([
      'Draw the arrows before you add. “Leaving” and “entering” are not a matter of taste once the meter is on the bench.',
      'A voltage sum that does not come back to the source is an arithmetic error, not a new law.',
      'Series-loop problems are Ohm’s law plus one sentence: the drops add to the source.'
    ])
  },
  {
    id: '07-capacitors',
    file: '07-capacitors.html',
    title: 'Capacitors and RC timing',
    short: 'Capacitors',
    blurb: 'Charge, the time constant, and why a capacitor is not a wire.',
    html: idea([
      'A capacitor stores energy in an electric field between two plates. Capacitance is in farads (F). A farad is enormous on a breadboard. You will meet microfarads (µF, 10⁻⁶ F) and nanofarads. The charge stored is capacitance times voltage. Current flows only while the voltage is changing. A capacitor is an open circuit to steady DC, after the brief charging current has died, and it passes the changes.',
      'Parallel capacitors add, the way parallel resistors do not. Series capacitors combine by reciprocals, the way parallel resistors do. The useful timing number for a resistor and a capacitor together is the time constant τ = R C, in seconds when R is in ohms and C is in farads. Charge the capacitor from a step of voltage and, after one time constant, it has covered about 63% of the trip (exactly 1 − 1/e). After five time constants it is about 99% done. Discharge it and one time constant leaves about 37% of the starting voltage.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['Q = C V', 'Charge, in coulombs'],
      ['I = C ΔV / Δt', 'Current when the voltage ramps'],
      ['Cparallel = C1 + C2', 'Parallel capacitors add'],
      ['1/Cseries = 1/C1 + 1/C2', 'Series capacitors use reciprocals'],
      ['τ = R C', 'Time constant, in seconds'],
      ['About 63% in one τ', 'Charging toward a new voltage. Five τ finishes the job.']
    ]) +
    lib.rcFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A 10 µF capacitor is charged to 5 V. How much charge is stored?',
      [
        'Convert: 10 µF = 10 × 10⁻⁶ F = 0.00001 F.',
        'Q = C V = 0.00001 × 5 = 0.00005 C.',
        '0.00005 C = 50 µC.',
        'The capacitor holds that charge until something, a resistor or your finger on a small part, gives it a path. The safety unit already had you measure before you grab leads. Same habit here.'
      ],
      '50 µC.') +
    worked(2,
      'R = 10 kΩ and C = 10 µF, in the series-then-to-ground arrangement. The input steps from 0 V to 5 V. Find τ, and the capacitor voltage after one time constant.',
      [
        'R = 10000 Ω. C = 0.00001 F.',
        'τ = R C = 10000 × 0.00001 = 0.1 s.',
        'After one time constant of charging, the capacitor has reached 1 − 1/e of the final voltage. 1 − 1/e = 0.632.',
        '0.632 × 5 = 3.16 V. It is not halfway. Halfway would be a different time. The curve is steep at the start and lazy at the end.'
      ],
      'τ = 0.1 s, and the capacitor is at 3.16 V.') +
    worked(3,
      'You want τ ≈ 1 s with a 10 µF capacitor. What resistance does that?',
      [
        'τ = R C, so R = τ / C.',
        'C = 10 × 10⁻⁶ F. R = 1 / 0.00001 = 100000 Ω.',
        '100000 Ω = 100 kΩ.',
        'Check: 100000 × 0.00001 = 1 s. A 100 kΩ resistor and a 10 µF capacitor is a one-second time constant. Five seconds and the charge or discharge is essentially finished.'
      ],
      '100 kΩ.') +
    worked(4,
      'You have two 10 µF capacitors. What do you get in parallel, and what do you get in series?',
      [
        'Parallel: capacitances add. 10 + 10 = 20 µF. You built a bigger bucket.',
        'Series: reciprocals. 1/C = 1/10 + 1/10 = 2/10, so C = 5 µF. Series capacitors are smaller than the smallest one, which is the opposite of series resistors.',
        'If they are electrolytics, the stripe still marks the negative lead, on each part, in the polarity the circuit asks for. Series electrolytics need care about how the voltage splits. For this course, use one correctly rated part instead of stacking electrolytics.'
      ],
      '20 µF in parallel, 5 µF in series.') +
    '<h2>Practice</h2>\n' +
    practice(1, '100 µF charged to 12 V. Find the charge.',
      '<p>100 µF = 0.0001 F. Q = 0.0001 × 12 = 0.0012 C = 1.2 mC.</p>') +
    practice(2, '1 kΩ and 1 µF. Find τ.',
      '<p>1 µF = 10⁻⁶ F. τ = 1000 × 10⁻⁶ = 0.001 s = 1 ms.</p>') +
    practice(3, 'Using that same 1 ms time constant, about how long until a charge from 0 V toward a new supply is finished?',
      '<p>Five time constants: 5 × 1 ms = 5 ms. The capacitor is then about 99% of the way to the final voltage.</p>') +
    watch([
      'Farads, not microfarads, belong in τ = R C unless you are deliberately using a scaled shortcut. Convert.',
      'Parallel capacitors add. Series capacitors do not.',
      'Electrolytic polarity is not optional. The stripe is negative.'
    ])
  },
  {
    id: '08-inductors',
    file: '08-inductors.html',
    title: 'Inductors, briefly',
    short: 'Inductors',
    blurb: 'Current does not jump. A coil switched off makes a voltage spike unless a diode gives it a path.',
    html: idea([
      'An inductor stores energy in a magnetic field. Inductance is in henries (H). Breadboard coils are millihenries. The defining behavior is the opposite of a capacitor’s: voltage appears when the current is changing, and the current through an inductor does not jump. A steady DC current eventually sees only the wire resistance. The change is what the inductance fights.',
      'Series inductors add. Parallel inductors combine like parallel resistors. You will not design filters here. You will recognize a relay, a motor, and a solenoid as inductors, and you will put a diode across them so the turn-off spike has somewhere to go besides your transistor.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['V = L ΔI / Δt', 'Voltage across an inductor while current changes'],
      ['E = ½ L I²', 'Energy in the magnetic field'],
      ['Lseries = L1 + L2', 'Series inductors add'],
      ['Flyback diode', 'Cathode to the positive rail, across the coil']
    ]) +
    lib.inductorFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A 10 mH inductor has its current rise from 0 to 100 mA in 2 ms. What voltage appears across it during that rise?',
      [
        '10 mH = 0.01 H. 100 mA = 0.1 A. 2 ms = 0.002 s.',
        'The rate of change is ΔI / Δt = 0.1 / 0.002 = 50 A/s.',
        'V = L × 50 = 0.01 × 50 = 0.5 V.',
        'Half a volt is mild because the current was allowed 2 ms to change. Force the same change in a microsecond and the voltage is a thousand times larger. That is the spike.'
      ],
      '0.5 V.') +
    worked(2,
      'How much energy is in that 10 mH inductor at 100 mA?',
      [
        'E = ½ L I².',
        'I² = 0.1 × 0.1 = 0.01.',
        '½ × 0.01 × 0.01 = 0.00005 J = 50 µJ.',
        'Small energy, and it has to go somewhere when you open the switch. Into a diode it is harmless. Into a transistor junction it is a hole in the transistor.'
      ],
      '50 µJ.') +
    worked(3,
      'A relay coil is powered from +12 V and switched on the low side. Which way does the diode go, and what are two 10 mH inductors in series?',
      [
        'While the coil is on, the diode must be off, otherwise it would short the supply. The cathode, the bar, faces +12 V. The anode faces the switched end of the coil.',
        'At turn-off the coil current continues. It now forward-biases that diode and circulates until the energy is gone. The spike is clamped to about one diode drop above the rail.',
        'Two 10 mH parts in series add: 20 mH. Parallel, they would combine like resistors and give 5 mH. This course almost always uses one coil plus one diode, not a network of inductors.'
      ],
      'Cathode to +12 V. Two 10 mH coils in series are 20 mH.') +
    '<h2>Practice</h2>\n' +
    practice(1, '100 mH, and the current rises by 50 mA in 1 ms. Find the voltage during the rise.',
      '<p>L = 0.1 H. ΔI = 0.05 A. Δt = 0.001 s. ΔI/Δt = 50 A/s. V = 0.1 × 50 = 5 V.</p>') +
    practice(2, 'Two 10 mH inductors in parallel. What is the combination?',
      '<p>Same rule as two equal resistors: half of one, 5 mH.</p>') +
    practice(3, 'You leave the diode off a relay because “it worked once.” What fails, the steady voltage or the turn-off?',
      '<p>The steady-on voltage is whatever the supply is, and the coil is happy. The failure is the turn-off spike, when current is forced to stop. That spike is what punches through the switch. Put the diode back, cathode to the positive supply.</p>') +
    watch([
      'A missing flyback diode fails at turn-off, which is why the circuit can look fine until it switches.',
      'The diode is backwards during normal operation. If it is forwards, it shorts the coil and the supply.',
      'Henries in the formula, not millihenries, unless you scale both time and inductance on purpose.'
    ])
  },
  {
    id: '09-diodes',
    file: '09-diodes.html',
    title: 'Diodes, LEDs, and the series resistor',
    short: 'Diodes and LEDs',
    blurb: 'One-way parts, the forward drop, and the resistor that keeps an LED alive.',
    html: idea([
      'A diode conducts one way. In the forward direction a silicon diode drops about 0.7 V and then the current is set by the rest of the circuit, not by the diode being a resistor. An LED is a diode that makes light. Its forward drop is higher and depends on the color: a red LED is often near 1.8 V to 2.2 V, a green one a bit more, a blue or white one often near 3.0 V to 3.4 V. Use the number in the problem, or the datasheet, not a guess you marry forever.',
      'An LED on a stiff supply with no series resistor is a short with a pretty color, briefly. The resistor eats the voltage the LED does not, and that sets the current. Subtract the forward drop from the supply, then divide by the current you want. After you pick a real resistor from the drawer, recompute the current. Do not skip that second pass.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['R = (Vsupply − Vf) / If', 'Series resistor for a diode or LED'],
      ['I = (Vsupply − Vf) / R', 'Current once a real resistor is chosen'],
      ['P = (Vsupply − Vf) × I', 'Heat in the resistor, not in the LED'],
      ['Vf ≈ 0.7 V', 'A small silicon diode, forward. An LED is higher.']
    ]) +
    lib.ledFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A 5 V supply, a red LED with Vf = 2.0 V, and a target of 10 mA. Choose a common resistor and find the current and the resistor power you actually get.',
      [
        'The resistor must drop 5 − 2.0 = 3 V.',
        'Ideal resistance: R = 3 / 0.010 = 300 Ω.',
        '330 Ω is the common part just above 300 Ω, which keeps the current on the safe side of the target. Actual current: I = 3 / 330 = 9.09 mA.',
        'Power in the resistor: P = 3 × 0.00909 = 0.0273 W = 27.3 mW. A ¼ W resistor does not notice.'
      ],
      'Use 330 Ω. Current is 9.09 mA. Resistor heat is 27.3 mW.') +
    worked(2,
      'A 9 V battery, a blue LED with Vf = 3.2 V, target 15 mA. What resistor, and what current with the nearest common value of 390 Ω?',
      [
        'The resistor drops 9 − 3.2 = 5.8 V.',
        'R = 5.8 / 0.015 = 387 Ω.',
        '390 Ω is already sitting on that number. I = 5.8 / 390 = 14.9 mA.',
        'Close enough to 15 mA that you stop. If you had been forced to 470 Ω, you would recompute and accept a dimmer LED rather than go under the calculated resistance and over the current.'
      ],
      '387 Ω calculated, 390 Ω used, 14.9 mA.') +
    worked(3,
      'You only have 3.3 V, and you want 10 mA. A blue LED in the bag is specified at Vf = 3.2 V. A red one is specified at 1.8 V. Which LED, and what resistor?',
      [
        'Blue: the resistor would drop 3.3 − 3.2 = 0.1 V. R = 0.1 / 0.01 = 10 Ω for a 10 mA target. There is almost no headroom. Vf moves with temperature and from part to part, so the current is a guess. Skip the blue LED on a 3.3 V rail.',
        'Red: the resistor drops 3.3 − 1.8 = 1.5 V. R = 1.5 / 0.01 = 150 Ω.',
        '150 Ω is a standard value. I = 1.5 / 150 = 10 mA on the nose, using the stated Vf.',
        'Backwards, an LED on DC stays dark until you exceed its reverse rating, often only a few volts. Flip it. Do not raise the supply to “make it work.”'
      ],
      'Use the red LED and 150 Ω. Do not put the blue LED on 3.3 V.') +
    worked(4,
      'Someone wires the LED with no resistor “just to test it” on a 5 V rail. Describe the current, without pretending the LED is a resistor of zero ohms.',
      [
        'Once the LED is forward, the supply still has 5 − Vf volts left and almost nothing to drop them across. Wire and the supply’s own resistance are a fraction of an ohm to a few ohms.',
        'Even a generous 5 Ω of stray resistance at 3 V of leftover headroom is I = 3 / 5 = 0.6 A. A small LED wants something near 0.01 A.',
        'The LED, the supply, or both, give up. The test taught you that the resistor is the component, not an accessory.',
        'A current-limited bench supply set to 10 mA is a fair way to test an LED. A USB port is not a current-limited bench supply.'
      ],
      'The current runs away, on the order of hundreds of milliamps. Always use the series resistor.') +
    '<h2>Practice</h2>\n' +
    practice(1, '5 V, Vf = 1.8 V, target 20 mA. Find the ideal resistor, then the current if you use 180 Ω.',
      '<p>Headroom = 5 − 1.8 = 3.2 V. R = 3.2 / 0.02 = 160 Ω. With 180 Ω, I = 3.2 / 180 = 17.8 mA.</p>') +
    practice(2, '12 V, Vf = 2.1 V, target 10 mA. Find the ideal resistor, then the current with 1 kΩ.',
      '<p>Headroom = 12 − 2.1 = 9.9 V. R = 9.9 / 0.01 = 990 Ω. With 1 kΩ, I = 9.9 / 1000 = 9.9 mA.</p>') +
    practice(3, 'The LED lights when the long lead faces the resistor and stays dark when you flip it. Which way is correct, and what do you not do next?',
      '<p>The way that lights is the forward way: long lead, the anode, toward the resistor and the positive side. Leave it there. Do not raise the voltage to force the dark orientation. That orientation is reverse bias.</p>') +
    watch([
      'Subtract Vf before you divide. Using the full supply voltage makes the resistor too big and the LED dim, or, if you forget the resistor entirely, destroys the LED.',
      'Pick the next higher common resistor when the ideal value is not in the drawer, then recompute I.',
      'Blue and white LEDs need more headroom than red ones. A 3.3 V pin is a bad match for a 3.2 V LED.'
    ])
  },
  {
    id: '10-transistors',
    file: '10-transistors.html',
    title: 'Transistors as switches',
    short: 'Transistors',
    blurb: 'A small base current turns a larger collector current fully on. The base resistor is not optional.',
    html: idea([
      'A small NPN transistor, the usual junk-box part being something like a 2N3904 or a 2N2222, can act as a switch. A little current into the base lets a larger current flow from collector to emitter. For a switch you want it fully on, saturated, not halfway. A reliable beginner rule is to force the base current to about a tenth of the collector current. The datasheet current gain is for an amplifier, and it is too optimistic for a switch that must look like a closed contact.',
      'The low-side arrangement is the one to memorize. Emitter to ground. Load between the positive rail and the collector. A resistor between the driving pin and the base. When the base-emitter junction is on, it drops about 0.7 V, like a silicon diode. The base resistor is what keeps that diode from shorting the pin to ground. When the switch is on hard, the collector-to-emitter voltage is only a few tenths of a volt. Subtract that, about 0.2 V, when you size an LED resistor on a 5 V rail. Read the pinout on the bag. Do not guess which lead is the emitter.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['Ib ≈ Ic / 10', 'Forced-beta rule for a saturated switch'],
      ['Rb = (Vpin − 0.7) / Ib', 'Base resistor'],
      ['Rc = (Vsupply − Vf − 0.2) / Iled', 'LED resistor in the collector, allowing a small Vce'],
      ['Flyback diode across a coil', 'Same diode as the inductor unit']
    ]) +
    lib.transistorFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'A 5 V rail, an NPN low-side switch, and an LED with Vf = 2.0 V. You want about 10 mA. The driving pin is also 5 V. Size the collector resistor and the base resistor.',
      [
        'The LED resistor drops the supply, minus the LED, minus about 0.2 V of Vce(sat): 5 − 2.0 − 0.2 = 2.8 V.',
        'For 10 mA, Rc = 2.8 / 0.01 = 280 Ω. Use 330 Ω so the current is a bit under the target. Actual LED current: I = 2.8 / 330 = 8.48 mA.',
        'Base current, using the tenth rule on the current you will actually switch: Ib ≈ 8.48 mA / 10 = 0.848 mA.',
        'Rb = (5 − 0.7) / 0.000848 = 4.3 / 0.000848 = 5070 Ω. The common part just under that is 4.7 kΩ, which still supplies plenty of base current. Check it: Ib = 4.3 / 4700 = 0.915 mA. The ratio Ic/Ib = 8.48 / 0.915 ≈ 9.3, close to the forced ten, and on the “more base drive” side of the ideal 5070 Ω.'
      ],
      '330 Ω in the collector (8.48 mA in the LED) and 4.7 kΩ in the base (0.915 mA).') +
    worked(2,
      'A relay coil draws 80 mA from 5 V when it is on. The pin that drives the base is 5 V. Size the base resistor, and place the diode.',
      [
        'Forced base current: Ib = 80 mA / 10 = 8 mA.',
        'Rb = (5 − 0.7) / 0.008 = 4.3 / 0.008 = 537.5 Ω.',
        '470 Ω is the common value just below that, so the base is driven a little harder rather than a little softer. Ib = 4.3 / 470 = 9.15 mA.',
        'The diode goes across the coil, not across the transistor’s base. Cathode to +5 V, anode to the collector. It is off while the relay is on. It conducts when the transistor turns off and the coil current has to go somewhere.'
      ],
      'Use 470 Ω for the base (9.15 mA). Diode cathode to +5 V.') +
    worked(3,
      'The base resistor is left out “because the transistor is the switch.” The emitter is grounded and the pin is 5 V. What does the pin see?',
      [
        'The base-emitter junction is a diode to ground. Without Rb, the pin is connected to that diode and nothing else.',
        'The pin tries to hold 5 V. The junction wants to sit near 0.7 V. The difference falls across the pin’s own output resistance, which is small on purpose.',
        'The current is whatever the pin can shove, often more than its absolute maximum. The pin is the part that fails. Sometimes the junction fails with it.',
        'There is no useful estimate that makes this safe. The repair is the resistor from the previous problems, every time, including “just for a second.”'
      ],
      'The pin is nearly shorted to ground through the base-emitter diode. Always fit Rb.') +
    '<h2>Practice</h2>\n' +
    practice(1, 'The collector current is 20 mA and the pin is 5 V. Find the ideal base resistor and the current you get with 2.2 kΩ.',
      '<p>Ib = 20 / 10 = 2 mA. Rb = (5 − 0.7) / 0.002 = 4.3 / 0.002 = 2150 Ω. With 2.2 kΩ, Ib = 4.3 / 2200 = 1.95 mA, which is the right neighborhood.</p>') +
    practice(2, 'On an NPN used as a low-side switch, which way does the emitter arrow point, and where does the emitter connect?',
      '<p>The arrow points out of the emitter, and the emitter connects to ground. The load is on the collector, up at the positive rail.</p>') +
    practice(3, 'An 80 mA relay and a 3.3 V pin. What base resistor would the tenth-rule ask for, and why might you refuse to build it?',
      '<p>Ib = 8 mA. Rb = (3.3 − 0.7) / 0.008 = 2.6 / 0.008 = 325 Ω. That asks the pin for 8 mA continuously. If the datasheet’s per-pin limit is under 8 mA, do not build it. Use a logic-level MOSFET, or a second transistor, instead of overloading the pin.</p>') +
    watch([
      'No base resistor, no experiment. The junction is a diode to ground.',
      'A coil without the flyback diode kills the transistor at turn-off, not while it is sitting on.',
      'The hFE number in the datasheet is not the factor of ten. The ten is a saturation habit.'
    ])
  },
  {
    id: '11-bench',
    file: '11-bench.html',
    title: 'Schematics, breadboards, and the meter',
    short: 'Bench',
    blurb: 'Read the drawing, place the leads, and measure without blowing the fuse.',
    html: idea([
      'A schematic is a map of electrical connections, not a picture of the board. A wire on the drawing is a connection. A corner is just a corner. A dot where wires meet is a node, the same voltage all the way along that wire. The zigzag, or a rectangle in some drawings, is a resistor. The LED symbol is a diode triangle plus a bar, with arrows for the light. The bar is the cathode. Ground is the reference you measure from, drawn as a tapering stack of lines.',
      'A solderless breadboard hides the connections. In a numbered column, the five holes lettered a through e are one node. The five holes on the other side of the center channel are a different node. The colored rails along the edge run a long way, and on many boards they are broken in the middle. Look for a gap in the colored line before you trust the rail. A part does nothing useful if both leads sit in the same set of five holes. That placement shorts the part.',
      'The meter has three jobs and they are not the same jack. Voltage is measured in parallel, red lead on the more positive side, meter set to volts, red lead in the voltage jack. Current is measured in series: you open the circuit and the meter completes it, and the red lead usually moves to a current jack. Resistance and continuity are measured with the circuit’s own power off, and preferably with the part out, so some other path does not lie to you. The failure mode worth memorizing is leaving the red lead in the current jack and then probing a voltage. The meter becomes a short. The fuse opens, if you are lucky.'
    ]) +
    '<h2>Key checks</h2>\n' +
    formulas([
      ['Voltage: parallel, power on', 'Red lead at the higher potential'],
      ['Current: series, power on', 'Break the circuit. Mind the jack and the fuse.'],
      ['Ohms: power off', 'Out of circuit if another path exists'],
      ['Same column of five = same node', 'Both leads in one column is a short']
    ]) +
    lib.breadboardFigure() +
    lib.meterFigure() +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'The drawing shows 9 V, then a resistor, then an LED, then ground. Which way does the LED face?',
      [
        'Conventional current leaves the positive terminal, goes through the resistor, then through the LED, then back to the battery’s negative terminal.',
        'The LED conducts from anode to cathode. The anode is the triangle side, usually the longer lead. The cathode is the bar, usually the shorter lead and the flat on the rim.',
        'Anode toward the resistor and the positive battery terminal. Cathode toward ground.',
        'If you build it backwards the LED stays dark and the resistor still limits the tiny leakage. Flip the LED. Do not remove the resistor.'
      ],
      'Anode toward the resistor, cathode to ground.') +
    worked(2,
      'Both leads of a resistor are pressed into holes a and b of column 7. What is the resistance between those leads, as the breadboard sees it?',
      [
        'Holes a through e in one column are tied together inside the board.',
        'Both leads are in that set, so the breadboard connects them with a metal strip.',
        'The resistor is in parallel with a near-short. The combination is about 0 Ω. The part is not “in the circuit.” It is bypassed.',
        'Move one lead to a different column. The body of the resistor can span the gap. The leads are what matter.'
      ],
      'About 0 Ω. It is shorted. Move one lead to another column.') +
    worked(3,
      'The built circuit is 9 V, a 1 kΩ resistor, and an LED you take as Vf = 2.0 V. Predict the current and the voltage the meter should show across the resistor.',
      [
        'The resistor does not see all 9 V. The LED takes 2.0 V of it.',
        'I = (9 − 2.0) / 1000 = 7 / 1000 = 0.007 A = 7 mA.',
        'The resistor drop is I R = 0.007 × 1000 = 7 V. Or simply 9 − 2.',
        'Put the meter on volts, red lead on the battery side of the resistor, black lead on the LED side. Expect about 7 V. Across the LED, expect about 2 V. The two readings must add to about 9 V. If they add to 6 V, you are not across the parts you think you are, or the battery is sagging.'
      ],
      '7 mA in the loop, about 7 V across the resistor, about 2 V across the LED.') +
    worked(4,
      'The red lead is still in the mA jack from a current measurement. You set the dial to volts anyway and touch the leads across the 9 V battery. What happens?',
      [
        'The dial does not move the lead. The current jack is a low resistance, a shunt, by design.',
        'Across the battery, that shunt is nearly a short. Current is limited by the shunt, the leads, and the battery, and it is far above the milliamp range.',
        'The meter’s fuse opens, which is the cheap outcome. A meter with no fuse, or the wrong fuse someone replaced with wire, can damage the shunt.',
        'The recovery is a new fuse of the rating printed on the meter, the red lead back in the voltage jack, and a habit: look at the jack before you look at the dial.'
      ],
      'You short the battery through the meter. Expect a blown fuse. Move the lead back to the voltage jack.') +
    '<h2>Practice</h2>\n' +
    practice(1, 'You want the voltage across an LED that is already in a powered circuit. Parallel or series? Which jack?',
      '<p>Parallel. Volts jack, dial on DC volts, red lead on the anode side, black lead on the cathode side. You do not disconnect the LED.</p>') +
    practice(2, 'You want the current through that same LED. What has to be true of the wiring before the reading means anything?',
      '<p>The meter must be in series with the LED. Unhook one LED lead, put the meter between that lead and the node it came from, red lead in the current jack, dial on mA. Start on a range above the current you expect. When you are done, move the red lead back.</p>') +
    practice(3, 'The rail is marked red along the whole edge, and your input on the left end does not appear on the right end. What do you look for?',
      '<p>A break in the colored line, usually at the middle of the board. Many rails are two separate strips. Jumper the gap, or move the wire to the half you are actually using.</p>') +
    watch([
      'The schematic does not show the breadboard columns. You choose columns so that connected leads share a column and unconnected leads do not.',
      'Look at the jack, then the dial, then the circuit. In that order.',
      'Ohms measurements with the power still on are not clever. They are how meters and parts get hurt.'
    ])
  },
  {
    id: '12-arduino',
    file: '12-arduino.html',
    title: 'From the breadboard to Arduino',
    short: 'Arduino',
    blurb: 'A pin is a small, voltage-limited switch. The LED resistor is the same formula, then the sketch.',
    html: idea([
      'An Arduino pin is not a power supply. It is a voltage source with a small current budget. On an Uno, a HIGH output is about 5 V. On a typical ESP32 dev board it is about 3.3 V, and those pins are not happy receiving 5 V from somewhere else. Either way, an LED still needs the series resistor from the diode unit. Keep the LED current at or under 10 mA unless the board’s datasheet, for that pin, says you may do more. Ten milliamps is enough light and a polite load.',
      'The sketch below turns a pin on and off. HIGH means the pin is at the board’s high voltage, and the LED lights if the resistor and the LED go from that pin to ground, anode toward the pin. LOW turns it off. <code>delay</code> waits in milliseconds and blocks everything else, which is fine for a first blink and a bad habit later. Compiling in Aetherium downloads a firmware file. Getting that file onto the chip still takes a USB cable and the usual flash tool for the board. The point of this unit is the circuit and the sketch, which you can write and compile here.'
    ]) +
    '<h2>Key formulas</h2>\n' +
    formulas([
      ['R = (Vpin − Vf) / If', 'Same LED formula. Vpin is 5 V or 3.3 V.'],
      ['Stay at or under 10 mA', 'Unless that pin’s datasheet allows more'],
      ['pinMode(pin, OUTPUT)', 'Once, in setup'],
      ['digitalWrite(pin, HIGH)', 'On, if the LED points from the pin toward ground']
    ]) +
    lib.ledFigure() +
    '<h2>A sketch</h2>\n' +
    '<p>Uno users: set <code>ledPin</code> to 13 and use the board’s LED, or your own LED and resistor on that pin. ESP32 DevKit users: GPIO 2 is a common onboard LED, and boards differ. If it stays dark, trust the silk and the resistor on your own LED, not a rumor about the pin number.</p>\n' +
    '<pre><code>const int ledPin = 13; // ESP32 DevKit: try 2 if you are using the onboard LED\n\nvoid setup() {\n  pinMode(ledPin, OUTPUT);\n}\n\nvoid loop() {\n  digitalWrite(ledPin, HIGH);\n  delay(400);\n  digitalWrite(ledPin, LOW);\n  delay(400);\n}</code></pre>\n' +
    '<p><a class="btn-gold" href="/ide.html">Open Aetherium IDE</a></p>\n' +
    '<p>In the editor, choose Arduino Uno or ESP32 DevKit V1, paste the sketch, and press Compile. From the dashboard, <a href="/#ide">Aetherium IDE</a> asks you to sign in and then opens the same editor.</p>\n' +
    '<h2>Worked problems</h2>\n' +
    worked(1,
      'An Uno pin at 5 V drives a red LED, Vf = 2.0 V, target 10 mA, anode toward the pin, cathode toward ground through the resistor (or resistor then LED — the order of those two series parts does not matter). Pick the resistor and the real current.',
      [
        'Headroom = 5 − 2.0 = 3 V.',
        'Ideal R = 3 / 0.01 = 300 Ω.',
        'Use 330 Ω. I = 3 / 330 = 9.09 mA.',
        '9.09 mA is under the 10 mA habit and far under an Uno pin’s absolute maximum. This is the circuit to build.'
      ],
      '330 Ω, 9.09 mA.') +
    worked(2,
      'An ESP32 pin at 3.3 V, a red LED with Vf = 1.8 V, target 8 mA. Find the ideal resistor and the current with 220 Ω.',
      [
        'Headroom = 3.3 − 1.8 = 1.5 V.',
        'R = 1.5 / 0.008 = 187.5 Ω.',
        '220 Ω is the common step up. I = 1.5 / 220 = 6.82 mA.',
        '6.82 mA is a comfortable ESP32 load. Do not “borrow” 5 V from the Uno world and feed it into this pin. The LED circuit stays on the 3.3 V pin and ground.'
      ],
      '187.5 Ω calculated, 220 Ω used, 6.82 mA.') +
    worked(3,
      'The same ESP32 pin, and a blue LED with Vf = 3.2 V. Why is this a bad blink, and what do you change?',
      [
        'Headroom = 3.3 − 3.2 = 0.1 V. The resistor would have to be about 10 Ω to push 10 mA, and the real Vf may be higher than 3.2 V, in which case the LED never fully turns on.',
        'You cannot fix it by wiring the LED to a 5 V pin on a different board while the ESP32 pin drives it, unless you have designed a transistor switch. The ESP32 pin itself is not a 5 V part.',
        'Change the LED to red or to another color whose Vf sits near 2 V, and use the resistor from the previous problem.',
        'If you truly need the blue LED, power it from a higher supply and switch it with the transistor unit, base driven by the 3.3 V pin through Rb, and check that the base current is something the pin can spare.'
      ],
      'Not enough headroom. Use a red LED on the 3.3 V pin, or a transistor and a higher supply for the blue one.') +
    '<h2>Practice</h2>\n' +
    practice(1, 'Uno pin, Vf = 2.2 V, target 8 mA. Ideal resistor, then the current with 390 Ω.',
      '<p>Headroom = 5 − 2.2 = 2.8 V. R = 2.8 / 0.008 = 350 Ω. With 390 Ω, I = 2.8 / 390 = 7.18 mA.</p>') +
    practice(2, 'The LED is wired from the pin to ground with no resistor, and the pin is commanded HIGH. What have you built?',
      '<p>A near-short from the pin to ground through the LED’s forward junction. The pin current runs away, the same failure as a resistorless LED on a supply. Add the series resistor before you upload.</p>') +
    practice(3, 'The sketch delays 400 ms on and 400 ms off. What is the blink frequency?',
      '<p>One full cycle is 400 + 400 = 800 ms = 0.8 s. Frequency = 1 / 0.8 = 1.25 Hz. The LED is on half the time.</p>') +
    watch([
      '5 V boards and 3.3 V boards are not interchangeable at the pin. Read the silkscreen before you copy a resistor.',
      'The resistor formula did not change because a microcontroller showed up. Only Vpin changed.',
      'Compile in the IDE downloads firmware. It does not, by itself, flash the board.'
    ])
  }
];

function indexPage(list) {
  const rows = list.map(function (unit, i) {
    const n = String(i + 1).padStart(2, '0');
    return '<li><a class="unit-row" href="/learn/' + unit.file + '" data-unit="' + unit.id + '">' +
      '<span class="check" aria-hidden="true"></span>' +
      '<span class="unit-body"><span class="unit-kicker">Unit ' + n + '</span>' +
      '<span class="unit-title">' + unit.title + '</span>' +
      '<span class="unit-blurb">' + unit.blurb + '</span></span>' +
      '<span class="unit-state">Not started</span></a></li>';
  }).join('\n');

  const body =
    '<p class="kicker">Learn</p>\n' +
    '<h1>Electronics crash course</h1>\n' +
    lib.creditBanner('Darcy designed and adapted this course. The source textbooks are by Tony R. Kuphaldt. Darcy did not write those books.') +
    '\n<p class="lede">Twelve short units. Each one is the idea, the formulas, fully worked problems, then practice. Reveal the answer after you have tried it. A 9 V battery or a USB 5 V supply is the only power you need.</p>\n' +
    '<p><a class="btn-gold" href="/learn/reference/">Open the reference handbook</a></p>\n' +
    '<p class="progress-line" id="progress-count">0 of ' + list.length + ' units marked complete in this browser.</p>\n' +
    '<ol class="how"><li>Read the idea and the formulas.</li><li>Work the solved problems with the steps covered, then uncover them.</li><li>Do the practice set and reveal each answer.</li><li>Mark the unit complete. The checkmark stays in this browser.</li></ol>\n' +
    '<ul class="unit-list">\n' + rows + '\n</ul>\n' +
    '<button type="button" class="btn-line" id="clear-progress">Clear checkmarks</button>\n' +
    '<p class="lede" style="margin-top:18px">Numbers are exact when the arithmetic lands cleanly, and otherwise rounded to three significant figures. Adapted from Tony R. Kuphaldt’s open textbooks under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The wording and the problems here are a rewrite. <a href="/learn/credits.html">Credits and licenses</a>.</p>\n';

  return lib.shell({
    title: 'Electronics crash course · Learn · Demby Software Systems',
    current: 'course',
    body: body
  });
}

function creditsPage() {
  const body =
    '<p class="kicker">Learn</p>\n' +
    '<h1>Credits and licenses</h1>\n' +
    lib.creditBanner('Curriculum design and adaptation. Darcy is the designer of this course and the reference handbook. He is not the author of the source textbooks below.') +
    '\n<p class="lede">This course is an adaptation. The electronics was learned from open textbooks that allow commercial reuse with attribution. The pages on this site are a condensed rewrite, not a mirror of those books.</p>\n' +
    '<h2>Sources</h2>\n' +
    '<ul>\n' +
    '<li><a href="https://www.ibiblio.org/kuphaldt/electricCircuits/">Lessons in Electric Circuits</a>, Tony R. Kuphaldt. Copyright (C) 2000-2023, Tony R. Kuphaldt. The DC volume’s Appendix 3 states <a href="https://www.ibiblio.org/kuphaldt/electricCircuits/DC/DC_A3.html">Creative Commons Attribution 4.0</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, <a href="https://creativecommons.org/licenses/by/4.0/legalcode">legal code</a>). That appendix allows copying and adaptation for any purpose, including commercial use, if you credit the author, link the license, and indicate changes.</li>\n' +
    '<li><a href="https://www.ibiblio.org/kuphaldt/socratic/model/">Modular Electronics Learning (ModEL) project</a>, Tony R. Kuphaldt. Copyright © 2016-2026, Tony R. Kuphaldt. Licensed <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. The project page says every file may be reused if original authorship is attributed to him.</li>\n' +
    '</ul>\n' +
    '<h2>What changed</h2>\n' +
    '<p>Darcy Demby, Core Curriculum Designer (DembySoftwareSystems), designed the unit sequence and adapted the material into this crash course and the reference handbook. The lesson text was rewritten and shortened into twelve units. The worked problems, the practice sets, and the SVG schematics are original to this site. Nothing here is a verbatim chapter. Tony R. Kuphaldt wrote the source textbooks. Darcy did not. Kuphaldt has not reviewed these pages and has not endorsed Demby Software Systems.</p>\n' +
    '<h2>Share-alike, and the licenses that were not used</h2>\n' +
    '<p>CC BY 4.0 is not a share-alike license. These lessons are not required to be relicensed under CC BY. They are required to carry the credit on each unit and on this page, and they do. No CC BY-SA text was adapted, so there is no share-alike duty to mark. NonCommercial material was not used, including MIT OpenCourseWare, because this site is allowed to show ads. All About Circuits pages were not copied. That site hosts its own edition of the books and its own terms. The sources above are the author’s copies on ibiblio.</p>\n' +
    '<p>The Lessons in Electric Circuits homepage still has a link labeled as the Creative Commons license that points at an old Design Science License file (<a href="https://www.ibiblio.org/kuphaldt/electricCircuits/Devel/dsl.html">Devel/dsl.html</a>). The appendix the homepage tells readers to consult is CC BY 4.0. This course follows that appendix.</p>\n' +
    '<h2>No warranty</h2>\n' +
    '<p>The source books are offered without any warranty, including the implied warranties of merchantability and fitness for a particular purpose. These lessons have the same limit. They are a study aid for low-voltage experiments. They are not a procedure for mains wiring, and they are not a substitute for the datasheet of the part in your hand.</p>\n' +
    '<p><a class="btn-line" href="/learn/">Back to the course</a></p>\n';
  return lib.shell({
    title: 'Credits and licenses · Learn · Demby Software Systems',
    current: 'credits',
    body: body
  });
}

const outDir = path.join(__dirname, '..', 'public', 'learn');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), indexPage(units));
fs.writeFileSync(path.join(outDir, 'credits.html'), creditsPage());
units.forEach(function (unit, i) {
  fs.writeFileSync(path.join(outDir, unit.file), lib.lessonPage(unit, i, units));
});

const checks = [
  ['02-ohm.html', (9 / 470 * 1000).toFixed(1) + ' mA'],
  ['02-ohm.html', '220 Ω'],
  ['02-ohm.html', (12 / 2200 * 1000).toFixed(2) + ' mA'],
  ['02-ohm.html', '4.8 mA'],
  ['02-ohm.html', '6.6 V'],
  ['02-ohm.html', '500 Ω'],
  ['03-power.html', (81 / 470).toFixed(3) + ' W'],
  ['03-power.html', '0.114 W'],
  ['03-power.html', '0.81 W'],
  ['04-series-parallel.html', (9 / 3200 * 1000).toFixed(2) + ' mA'],
  ['04-series-parallel.html', (9 / 3200 * 2200).toFixed(2) + ' V'],
  ['04-series-parallel.html', '3.20 kΩ'],
  ['05-dividers.html', '4.5 V'],
  ['05-dividers.html', (5 * 1.5 / 3.5).toFixed(2) + ' V'],
  ['06-kirchhoff.html', '4.32 V'],
  ['06-kirchhoff.html', '24 mA'],
  ['07-capacitors.html', '0.1 s'],
  ['07-capacitors.html', ((1 - Math.exp(-1)) * 5).toFixed(2) + ' V'],
  ['07-capacitors.html', '100 kΩ'],
  ['08-inductors.html', '0.5 V'],
  ['08-inductors.html', '50 µJ'],
  ['09-diodes.html', (3 / 330 * 1000).toFixed(2) + ' mA'],
  ['09-diodes.html', (3 / 330 * 3 * 1000).toFixed(1) + ' mW'],
  ['09-diodes.html', String(Math.round((9 - 3.2) / 0.015)) + ' Ω'],
  ['09-diodes.html', (5.8 / 390 * 1000).toFixed(1) + ' mA'],
  ['09-diodes.html', '150 Ω'],
  ['10-transistors.html', (2.8 / 330 * 1000).toFixed(2) + ' mA'],
  ['10-transistors.html', (4.3 / 470 * 1000).toFixed(2) + ' mA'],
  ['10-transistors.html', '537.5 Ω'],
  ['10-transistors.html', '325 Ω'],
  ['11-bench.html', '7 mA'],
  ['12-arduino.html', (1.5 / 220 * 1000).toFixed(2) + ' mA'],
  ['12-arduino.html', (2.8 / 390 * 1000).toFixed(2) + ' mA'],
  ['12-arduino.html', '1.25 Hz'],
  ['01-safety.html', '0.3125 J'],
  ['01-safety.html', '25 A']
];

let failed = 0;
checks.forEach(function (pair) {
  const html = fs.readFileSync(path.join(outDir, pair[0]), 'utf8');
  if (!html.includes(pair[1])) {
    console.error('Missing in ' + pair[0] + ': ' + pair[1]);
    failed += 1;
  }
});
units.forEach(function (unit) {
  const html = fs.readFileSync(path.join(outDir, unit.file), 'utf8');
  ['creativecommons.org/licenses/by/4.0', 'Kuphaldt', 'Show answer', 'Worked problem', '<svg', 'data-complete="' + unit.id + '"'].forEach(function (needle) {
    if (!html.includes(needle)) {
      console.error('Missing in ' + unit.file + ': ' + needle);
      failed += 1;
    }
  });
});
if (failed) {
  console.error(failed + ' checks failed');
  process.exit(1);
}
console.log('Wrote ' + units.length + ' units, index, and credits. Answer checks passed.');

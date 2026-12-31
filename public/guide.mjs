import {$,node} from './ui.mjs';
const topics=[
 ['How to use VayuLens',
 '1. Select a city at the top or explore the India map. Today shows modeled particles near that city. Tap a point on the chart to compare hours. All times are in Indian Standard Time (IST).',
 '2. Choose 7 days for weather and daily particle averages. The air feed usually covers about five days. A dash means a complete reading is unavailable.',
 '3. Open Predict AQI. Try real data or enter the city’s 4 pm bulletin. Add the day before if known. Choose a model and check the range and risk. In past examples, Show actual reveals what happened.'],
 ['What do the numbers mean?',
 'AQI means Air Quality Index. Higher numbers mean more pollution. India’s categories are Good (0–50), Satisfactory (51–100), Moderate (101–200), Poor (201–300), Very poor (301–400) and Severe (401–500).',
 'PM means particles in the air. PM2.5 includes particles up to about 2.5 micrometres wide. PM10 includes particles up to about 10. The unit µg/m³ means micrograms per cubic metre of air. A PM reading cannot replace an Indian AQI.',
 'Temperature is in degrees Celsius. Wind is speed in kilometres per hour. Humidity is the percentage of water vapour compared with what air can hold at that temperature. Rain is the highest hourly rain chance that day.'],
 ['Where does the data come from?',
 'Open-Meteo provides weather and particle forecasts from the Copernicus Atmosphere Monitoring Service (CAMS). The global air grid is about 45 km wide. Nearby places may share an estimate. The map shows a city, not a whole state. Artwork is illustrative.',
 'India’s Central Pollution Control Board (CPCB) publishes daily AQI reports. Two extractions by koushikxy and UrbanEmissions agreed on 6,801 overlapping values for the selected cities. That checks transcription, not sensor accuracy.'],
 ['How I built and trained it',
 'I used Python, pandas and scikit-learn to turn daily bulletins into examples. Each city’s AQI was paired with the next day. I skipped gaps. I tested model settings on 2023 and 2024 using earlier records only, trained through 2024, then used 2025 to set ranges and adjust risk probabilities.',
 'The models learn from 65,915 pairs, including 64,386 with a previous reading. They use the city, season, day, reading and historical patterns. Live weather is shown separately. JavaScript runs the saved models on your device. SVG draws the map and charts.'],
 ['Which model should I choose?',
 'Try Two-day trend if you have both readings. It learns how AQI changes. With just one value it switches to Boosted trees. Seasonal trees also looks at the surrounding months. Both tree methods combine many small decisions.',
 'The neural network learns combinations of clues. Ridge regression adds them with different weights. No change repeats the last reading. Compare them under Models, including the results for your own city.'],
 ['Can the predictions be wrong?',
 'Yes. Two-day trend averaged 16.47 points of error across 7,595 tests from 1 January to 22 November 2026. It missed 156 of 504 days above 200. This is a historical comparison. The period has already been studied and future results may differ.',
 'The range aims to include about 8 out of 10 readings over time. A separate model estimates the chance of poor air. For example, 20% means about 1 in 5 similar cases. We hide risk when too few similar readings exist. Smoke, dust and sudden weather changes can cause surprises.'],
 ['Privacy and session checks',
 'Typed AQI values stay in your tab unless you save a CSV spreadsheet. No GPS or tracking cookies are used. The host may record normal page requests. Each refresh requests the same list of public locations.']
];
export function guide(){
 const root=$('topics');if(root.childElementCount)return;
 for(const [i,[title,...texts]] of topics.entries()){
  const details=node('details');details.name='guide';details.open=i===0;
  details.append(node('summary',title),...texts.map(s=>node('p',s)));
  if(i===topics.length-1)details.append($('monitor'),$('feedback'));
  root.append(details);
 }
}

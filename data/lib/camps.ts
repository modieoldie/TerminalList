/**
 * Markets inside refugee camps and settlements. Their prices are real, but they describe a camp economy, often supplied
 * by aid, not the country, so they never count towards a national price. In Algeria WFP surveys only the camps near
 * Tindouf, and in Kenya and Uganda a large share of its markets are camps.
 */
const CAMP = /\(camp\)|inside camp|^camp\s|refugee|\(daadab\)|\(kakuma\)|^kakuma\b|kalobeyei/i;

export const isCamp = (market: string, region = '') => CAMP.test(market.trim()) || /^tindouf$/i.test(region.trim());

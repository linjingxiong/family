import {type Family} from './domain';

export type Guide = 'family'|'goal'|'first-bill';
export type OnboardingStage = Guide|'auth'|'loading'|'ready';
export function onboardingStage(signedIn:boolean, familyId:string, family:Family|null, admin:boolean):OnboardingStage {
  if(!signedIn)return 'auth';
  if(!familyId)return 'family';
  if(!family||family.id!==familyId)return 'loading';
  if(family.hasRecordedBill||family.bills.length)return 'ready';
  if(admin&&!family.goal)return 'goal';
  return 'first-bill';
}
export function guideKey(user:string,family:string,guide:Guide){
  return `jiayouyu.onboarding.v1.${user}.${guide==='family'?'account':family}.${guide}`;
}

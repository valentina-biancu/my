export const K=['clarify','navigate','prevent'];
export const N={bundle:'Heart Risk Navigator Bundle',clarify:'Clarify heart risk',navigate:'Navigate heart risk',prevent:'Prevent heart risk'};
export const U={clarify:'https://shyntesy.com/clarify',navigate:'https://shyntesy.com/navigate',prevent:'https://shyntesy.com/prevent',bundle:'https://shyntesy.com/'};
export const A={clarify:{i:'search',d:'Find what may be missing from your picture.',tools:[['questions','My questions','Capture what you want answered.','chat'],['snapshot','Known / Unknown','Sort what you know from what you don’t.','grid']]},
navigate:{i:'compass',d:'Connect results, diagnoses and family history.',tools:[['context','My working context','Everything relevant, in one place.','layers'],['briefing','Health-team briefing','Prepare focused discussion.','doc']]},
prevent:{i:'shield',d:'Carry one agreed action into results and review.',tools:[['plan','My Action Plan','One agreed action at a time.','check'],['results','Results and review','Record what changed — and what didn’t.','chart']]}};
export const I={clarify:{w:'For when results or questions leave the picture feeling incomplete.',g:['A structured heart risk audit','Known / Unknown / To discuss sorting','One better question for your next appointment']},
navigate:{w:'For when you already have signals that need context.',g:['Risk layers understood together','A structured navigation framework','A focused health-team briefing']},
prevent:{w:'For when an agreed action needs to carry into results and review.',g:['The 30-Day Heart Risk Action Programme','Results recording and prepared health-team review','A loop that returns results to what is known']},
bundle:{w:'All three areas as one connected purchase.',g:['Clarify, Navigate and Prevent together','One shared working context','Move between areas at your own pace']}};
export const T={};K.forEach(function(k){A[k].tools.forEach(function(t){T[t[0]]={a:k,n:t[1],d:t[2],i:t[3]}})});
export const RC=[['heart','Your heart','How it works, and why it’s worth protecting.','heart'],['quiet','The quiet epidemic','Hidden and incomplete heart risk, explained.','search'],['risks','Risks we live with','The everyday risks many of us carry without knowing.','layers'],['questions','Ten questions worth asking','Better questions for your next health-team conversation.','chat']];

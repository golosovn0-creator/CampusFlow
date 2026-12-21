export const DRAFT_KEY='spacebook:draft:v1';
export const emptyDraft=()=>({spaceId:null,date:'',startHour:9,hours:1,people:1,serviceIds:[]});
// TODO: implement load, save, reset, update and guards. Store JSON with version.
// Revalidate loaded input; handle malformed JSON and denied storage.

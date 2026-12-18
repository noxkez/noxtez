import {test,expect} from "@playwright/test";
test("voice preview selects only local matching voices and uses the selected language",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await page.addInitScript(()=>{
    const synth=new EventTarget();
    const sample=(voiceURI:string,name:string,lang:string,localService:boolean)=>({voiceURI,name,lang,localService,default:false});
    Object.assign(synth,{
      getVoices:()=>[sample("te-offline","Telugu offline","te-IN",true),sample("ta-remote","Tamil remote","ta-IN",false),sample("hi-offline","Hindi offline","hi-IN",true)],
      cancel:()=>{},
      speak:(utterance:SpeechSynthesisUtterance)=>{
        document.documentElement.dataset.playedLanguage=utterance.lang;
        document.documentElement.dataset.playedVoice=utterance.voice?.voiceURI;
        utterance.onstart?.call(utterance,{} as SpeechSynthesisEvent);
        utterance.onend?.call(utterance,{} as SpeechSynthesisEvent);
      }
    });
    class TestUtterance { constructor(readonly text:string){} }
    Object.defineProperty(window,"speechSynthesis",{value:synth,configurable:true});
    Object.defineProperty(window,"SpeechSynthesisUtterance",{value:TestUtterance,configurable:true});
  });
  await page.goto("/tools/regional-voice");
  await page.getByRole("button",{name:"Load reminder example"}).click();
  await expect(page.getByRole("textbox",{name:/Script \(up to/})).toHaveValue(/నమస్కారం/);
  await page.getByRole("button",{name:"Play script"}).click();
  await expect(page.locator("html")).toHaveAttribute("data-played-voice","te-offline");
  await expect(page.locator("html")).toHaveAttribute("data-played-language","te-IN");
  await page.getByRole("combobox",{name:/^Language/}).selectOption("ta");
  await expect(page.getByText(/No local Tamil voice is installed/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Play script"})).toBeDisabled();
  await expect(page.getByRole("combobox",{name:/^Installed voice/})).not.toContainText("Tamil remote");
});

// Offline examples only. These addresses never enter the server build.
(() => {
  const cities = {
    CGO:[['郑晓星','zheng'],['陈航','chen'],['周予安','yuan']],
    SHA:[['林海','lin.hai'],['江遥','jiang']],
    WUH:[['周清','zhou'],['杜晨','du']],
    NYC:[['Alex Morgan','alex'],['Riley Chen','riley']],
    DAC:[['Nadia Rahman','nadia'],['Sami Khan','sami']],
    LAX:[['Sam Lee','sam'],['Eva Park','eva']],
    LON:[['James Bell','james']],TYO:[['秋山','aki']]
  };
  window.PolarisDemoBook = async city => ({
    city, nextCursor:null, contacts:(cities[city]||[]).map(([name,id])=>({name,email:id+'@polaris.example'}))
  });
})();

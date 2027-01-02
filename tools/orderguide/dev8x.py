import statistics as st
def reg(x,y):
    mx=st.mean(x);my=st.mean(y);b=sum((a-mx)*(c-my) for a,c in zip(x,y))/sum((a-mx)**2 for a in x)
    r=b*(sum((a-mx)**2 for a in x)/sum((c-my)**2 for c in y))**.5;return round(b,3),round(r,3)

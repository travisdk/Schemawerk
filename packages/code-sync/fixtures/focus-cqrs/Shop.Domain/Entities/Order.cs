namespace Shop.Domain.Entities;

public class Order : Entity<int>
{
    public CustomerId CustomerId { get; set; }
    public Customer Customer { get; set; } = null!;
    public List<OrderLine> Lines { get; set; } = new();
    public OrderStatus Status { get; set; }
    public Money Total { get; set; } = null!;
}
